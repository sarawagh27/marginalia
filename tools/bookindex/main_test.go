package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestProcessBookValidAndDuplicateIDs(t *testing.T) {
	tmp := t.TempDir()
	bookDir := filepath.Join(tmp, "sample-book")
	if err := os.MkdirAll(bookDir, 0o755); err != nil {
		t.Fatal(err)
	}

	indexJSON := `{
  "books": [
    {
      "id": "sample-book",
      "title": "Sample Book",
      "author": "Test Author",
      "year": 1850,
      "wordCount": 14,
      "chapters": [
        { "title": "Chapter I", "file": "chapter-1.json" }
      ]
    }
  ]
}`
	if err := os.WriteFile(filepath.Join(tmp, "index.json"), []byte(indexJSON), 0o644); err != nil {
		t.Fatal(err)
	}

	validCh := `{
  "title": "Chapter I",
  "difficulty": "easy",
  "recap": "Opening scene.",
  "glossary": { "capricious": "unpredictable" },
  "paragraphs": [
    { "id": "p1", "text": "It was a bright and capricious morning in spring." },
    { "id": "p2", "text": "Every window stood open to the morning air." }
  ]
}`
	if err := os.WriteFile(filepath.Join(bookDir, "chapter-1.json"), []byte(validCh), 0o644); err != nil {
		t.Fatal(err)
	}

	reports, _, err := runCorpus(tmp, 2, true)
	if err != nil {
		t.Fatalf("runCorpus failed: %v", err)
	}
	if len(reports) != 1 {
		t.Fatalf("expected 1 report, got %d", len(reports))
	}
	r := reports[0]
	if len(r.Errors) != 0 {
		t.Fatalf("expected 0 errors, got %v", r.Errors)
	}
	if r.Words != 17 || r.GlossaryTerms != 1 || r.GuidedCount != 1 {
		t.Fatalf("unexpected counts: %+v", r)
	}
	if r.TokenFreq["morning"] != 2 {
		t.Fatalf("expected frequency 2 for 'morning', got %d", r.TokenFreq["morning"])
	}

	// Duplicate ID detection
	dupCh := `{
  "title": "Chapter I",
  "paragraphs": [
    { "id": "p1", "text": "First paragraph." },
    { "id": "p1", "text": "Duplicate id paragraph." }
  ]
}`
	if err := os.WriteFile(filepath.Join(bookDir, "chapter-1.json"), []byte(dupCh), 0o644); err != nil {
		t.Fatal(err)
	}
	reports, _, err = runCorpus(tmp, 1, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(reports[0].Errors) == 0 {
		t.Fatal("expected duplicate paragraph id error")
	}
}
