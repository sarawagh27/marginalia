package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"
)

type Catalog struct {
	Books []BookMeta `json:"books"`
}

type BookMeta struct {
	ID             string       `json:"id"`
	Title          string       `json:"title"`
	Author         string       `json:"author"`
	Year           int          `json:"year"`
	WordCount      int          `json:"wordCount"`
	GuidedChapters int          `json:"guidedChapters"`
	Chapters       []ChapterRef `json:"chapters"`
}

type ChapterRef struct {
	Title string `json:"title"`
	File  string `json:"file"`
}

type Paragraph struct {
	ID      string `json:"id"`
	Text    string `json:"text"`
	Modern  string `json:"modern"`
	Speaker string `json:"speaker"`
	Kind    string `json:"kind"`
}

type Chapter struct {
	Title      string            `json:"title"`
	Difficulty string            `json:"difficulty"`
	Recap      string            `json:"recap"`
	Glossary   map[string]string `json:"glossary"`
	Paragraphs []Paragraph       `json:"paragraphs"`
}

type BookReport struct {
	ID            string
	Title         string
	Chapters      int
	GuidedCount   int
	Paragraphs    int
	Words         int
	GlossaryTerms int
	UniqueTokens  int
	EstMinutes    int
	Errors        []string
	Warnings      []string
	TokenFreq     map[string]int
}

func tokenize(s string) []string {
	return strings.FieldsFunc(strings.ToLower(s), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsNumber(r)
	})
}

func processBook(booksDir string, meta BookMeta, collectTokens bool) BookReport {
	rep := BookReport{
		ID:       meta.ID,
		Title:    meta.Title,
		Chapters: len(meta.Chapters),
	}
	if collectTokens {
		rep.TokenFreq = make(map[string]int, 4096)
	}
	unique := make(map[string]struct{}, 4096)

	if len(meta.Chapters) == 0 {
		rep.Errors = append(rep.Errors, "book has no chapters listed in index.json")
		return rep
	}

	for ci, ref := range meta.Chapters {
		chPath := filepath.Join(booksDir, meta.ID, ref.File)
		raw, err := os.ReadFile(chPath)
		if err != nil {
			rep.Errors = append(rep.Errors, fmt.Sprintf("ch %d (%s): %v", ci+1, ref.File, err))
			continue
		}
		var ch Chapter
		if err := json.Unmarshal(raw, &ch); err != nil {
			rep.Errors = append(rep.Errors, fmt.Sprintf("ch %d (%s): invalid JSON: %v", ci+1, ref.File, err))
			continue
		}
		if len(ch.Paragraphs) == 0 {
			rep.Errors = append(rep.Errors, fmt.Sprintf("ch %d (%s): empty paragraphs", ci+1, ref.File))
			continue
		}
		if strings.TrimSpace(ch.Recap) != "" {
			rep.GuidedCount++
		}
		rep.GlossaryTerms += len(ch.Glossary)

		seenIDs := make(map[string]struct{}, len(ch.Paragraphs))
		for _, p := range ch.Paragraphs {
			if p.ID == "" {
				rep.Errors = append(rep.Errors, fmt.Sprintf("ch %d (%s): paragraph with empty id", ci+1, ref.File))
				continue
			}
			if _, dup := seenIDs[p.ID]; dup {
				rep.Errors = append(rep.Errors, fmt.Sprintf("ch %d (%s): duplicate paragraph id %q", ci+1, ref.File, p.ID))
			}
			seenIDs[p.ID] = struct{}{}

			if p.Kind != "stage" && strings.TrimSpace(p.Text) == "" {
				rep.Errors = append(rep.Errors, fmt.Sprintf("ch %d (%s): paragraph %q has empty text", ci+1, ref.File, p.ID))
			}
			rep.Paragraphs++
			words := strings.Fields(p.Text)
			rep.Words += len(words)

			for _, tok := range tokenize(p.Text) {
				if len(tok) < 2 {
					continue
				}
				unique[tok] = struct{}{}
				if collectTokens {
					rep.TokenFreq[tok]++
				}
			}
		}
	}

	rep.UniqueTokens = len(unique)
	if rep.Words > 0 {
		rep.EstMinutes = max(1, (rep.Words+100)/200)
	}
	if meta.WordCount > 0 {
		diff := rep.Words - meta.WordCount
		if diff < 0 {
			diff = -diff
		}
		if float64(diff)/float64(meta.WordCount) > 0.15 {
			rep.Warnings = append(rep.Warnings, fmt.Sprintf("wordCount drift: index=%d actual=%d", meta.WordCount, rep.Words))
		}
	}
	return rep
}

func runCorpus(booksDir string, workers int, collectTokens bool) ([]BookReport, time.Duration, error) {
	start := time.Now()
	indexBytes, err := os.ReadFile(filepath.Join(booksDir, "index.json"))
	if err != nil {
		return nil, 0, fmt.Errorf("read index.json: %w", err)
	}
	var cat Catalog
	if err := json.Unmarshal(indexBytes, &cat); err != nil {
		return nil, 0, fmt.Errorf("parse index.json: %w", err)
	}
	if len(cat.Books) == 0 {
		return nil, 0, fmt.Errorf("no books found in index.json")
	}

	if workers < 1 {
		workers = runtime.NumCPU()
	}
	if workers > len(cat.Books) {
		workers = len(cat.Books)
	}

	jobs := make(chan int, len(cat.Books))
	reports := make([]BookReport, len(cat.Books))
	var wg sync.WaitGroup

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range jobs {
				reports[idx] = processBook(booksDir, cat.Books[idx], collectTokens)
			}
		}()
	}

	for i := range cat.Books {
		jobs <- i
	}
	close(jobs)
	wg.Wait()

	return reports, time.Since(start), nil
}

type IndexExport struct {
	GeneratedAt string         `json:"generatedAt"`
	Books       int            `json:"books"`
	TotalWords  int            `json:"totalWords"`
	TopTerms    []TermStat     `json:"topTerms"`
	PerBook     []BookSummary  `json:"perBook"`
}

type TermStat struct {
	Term  string `json:"term"`
	Count int    `json:"count"`
}

type BookSummary struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	Chapters     int    `json:"chapters"`
	Words        int    `json:"words"`
	UniqueTokens int    `json:"uniqueTokens"`
	EstMinutes   int    `json:"estMinutes"`
}

func main() {
	cmd := "check"
	args := os.Args[1:]
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		cmd = args[0]
		args = args[1:]
	}

	fs := flag.NewFlagSet(cmd, flag.ExitOnError)
	booksDir := fs.String("dir", filepath.Join("public", "books"), "Path to books directory")
	workers := fs.Int("workers", runtime.NumCPU(), "Number of concurrent goroutine workers")
	outFile := fs.String("out", "", "Output JSON path for index subcommand")
	_ = fs.Parse(args)

	collect := cmd == "index"
	reports, elapsed, err := runCorpus(*booksDir, *workers, collect)
	if err != nil {
		fmt.Fprintf(os.Stderr, "bookindex error: %v\n", err)
		os.Exit(1)
	}

	totalWords := 0
	totalChapters := 0
	totalParas := 0
	totalErrors := 0

	switch cmd {
	case "check":
		for _, r := range reports {
			totalWords += r.Words
			totalChapters += r.Chapters
			totalParas += r.Paragraphs
			totalErrors += len(r.Errors)
			status := "OK"
			if len(r.Errors) > 0 {
				status = "FAIL"
			}
			fmt.Printf("[%s] %-22s %2d ch · %7d words · %5d vocab · ~%3d min\n",
				status, r.ID, r.Chapters, r.Words, r.UniqueTokens, r.EstMinutes)
			for _, e := range r.Errors {
				fmt.Fprintf(os.Stderr, "  error: %s: %s\n", r.ID, e)
			}
			for _, w := range r.Warnings {
				fmt.Printf("  warn:  %s: %s\n", r.ID, w)
			}
		}
		fmt.Printf("\nChecked %d books (%d chapters, %d paragraphs, %d words) across %d goroutines in %s\n",
			len(reports), totalChapters, totalParas, totalWords, min(*workers, len(reports)), elapsed.Round(time.Millisecond))
		if totalErrors > 0 {
			os.Exit(1)
		}

	case "stats":
		fmt.Printf("%-22s  %4s  %8s  %6s  %8s  %6s\n", "BOOK", "CH", "WORDS", "VOCAB", "GLOSS", "MIN")
		fmt.Println(strings.Repeat("-", 64))
		for _, r := range reports {
			totalWords += r.Words
			totalChapters += r.Chapters
			fmt.Printf("%-22s  %4d  %8d  %6d  %8d  %6d\n",
				r.ID, r.Chapters, r.Words, r.UniqueTokens, r.GlossaryTerms, r.EstMinutes)
		}
		fmt.Println(strings.Repeat("-", 64))
		fmt.Printf("TOTAL: %d books · %d chapters · %d words · checked in %s\n",
			len(reports), totalChapters, totalWords, elapsed.Round(time.Millisecond))

	case "index":
		globalFreq := make(map[string]int, 16384)
		var perBook []BookSummary
		for _, r := range reports {
			totalWords += r.Words
			perBook = append(perBook, BookSummary{
				ID:           r.ID,
				Title:        r.Title,
				Chapters:     r.Chapters,
				Words:        r.Words,
				UniqueTokens: r.UniqueTokens,
				EstMinutes:   r.EstMinutes,
			})
			for tok, c := range r.TokenFreq {
				globalFreq[tok] += c
			}
		}
		terms := make([]TermStat, 0, len(globalFreq))
		for tok, c := range globalFreq {
			terms = append(terms, TermStat{Term: tok, Count: c})
		}
		sort.Slice(terms, func(i, j int) bool {
			if terms[i].Count != terms[j].Count {
				return terms[i].Count > terms[j].Count
			}
			return terms[i].Term < terms[j].Term
		})
		if len(terms) > 250 {
			terms = terms[:250]
		}
		payload := IndexExport{
			GeneratedAt: time.Now().UTC().Format(time.RFC3339),
			Books:       len(reports),
			TotalWords:  totalWords,
			TopTerms:    terms,
			PerBook:     perBook,
		}
		encoded, err := json.MarshalIndent(payload, "", "  ")
		if err != nil {
			fmt.Fprintf(os.Stderr, "marshal failed: %v\n", err)
			os.Exit(1)
		}
		if *outFile != "" {
			if err := os.WriteFile(*outFile, encoded, 0o644); err != nil {
				fmt.Fprintf(os.Stderr, "write failed: %v\n", err)
				os.Exit(1)
			}
			fmt.Printf("Wrote corpus index (%d words, %d books) to %s in %s\n",
				totalWords, len(reports), *outFile, elapsed.Round(time.Millisecond))
		} else {
			fmt.Println(string(encoded))
		}

	default:
		fmt.Fprintf(os.Stderr, "unknown subcommand %q (expected check, stats, or index)\n", cmd)
		os.Exit(2)
	}
}
