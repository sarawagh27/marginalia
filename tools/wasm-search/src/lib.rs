use std::collections::{HashMap, HashSet};
use std::slice;
use std::sync::Mutex;

#[derive(Clone, Debug)]
struct IndexedDoc {
    doc_id: u32,
    is_modern: bool,
    len: u32,
    lower_text: String,
}

#[derive(Default)]
struct SearchEngine {
    docs: Vec<IndexedDoc>,
    postings: HashMap<String, Vec<(u32, u32)>>,
    total_tokens: u64,
    out_bytes: Vec<u8>,
    out_results: Vec<u32>,
}

static ENGINE: Mutex<Option<SearchEngine>> = Mutex::new(None);

fn with_engine<F, R>(f: F) -> R
where
    F: FnOnce(&mut SearchEngine) -> R,
{
    let mut guard = ENGINE.lock().expect("engine mutex poisoned");
    let engine = guard.get_or_insert_with(SearchEngine::default);
    f(engine)
}

/// Tokenizes ASCII/Unicode text into lowercase alphabetic/numeric word slices.
pub fn tokenize(text: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();

    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() {
            current.push(ch.to_ascii_lowercase());
        } else if ch == '\'' || ch == '\u{2019}' {
            // Keep internal apostrophes out of stem tails cleanly
            if current.ends_with('\'') {
                continue;
            }
            if !current.is_empty() {
                current.push('\'');
            }
        } else if !current.is_empty() {
            let trimmed = current.trim_matches('\'');
            if !trimmed.is_empty() {
                tokens.push(trimmed.to_string());
            }
            current.clear();
        }
    }

    if !current.is_empty() {
        let trimmed = current.trim_matches('\'');
        if !trimmed.is_empty() {
            tokens.push(trimmed.to_string());
        }
    }

    tokens
}

fn is_consonant(bytes: &[u8], i: usize) -> bool {
    match bytes[i] {
        b'a' | b'e' | b'i' | b'o' | b'u' => false,
        b'y' => {
            if i == 0 {
                true
            } else {
                !is_consonant(bytes, i - 1)
            }
        }
        _ => true,
    }
}

fn measure(stem: &str) -> usize {
    let bytes = stem.as_bytes();
    let mut m = 0;
    let mut i = 0;
    let n = bytes.len();

    while i < n && is_consonant(bytes, i) {
        i += 1;
    }
    while i < n {
        while i < n && !is_consonant(bytes, i) {
            i += 1;
        }
        if i >= n {
            break;
        }
        m += 1;
        while i < n && is_consonant(bytes, i) {
            i += 1;
        }
    }
    m
}

fn has_vowel(stem: &str) -> bool {
    let bytes = stem.as_bytes();
    (0..bytes.len()).any(|i| !is_consonant(bytes, i))
}

fn ends_double_consonant(stem: &str) -> bool {
    let b = stem.as_bytes();
    let n = b.len();
    n >= 2 && b[n - 1] == b[n - 2] && is_consonant(b, n - 1)
}

fn ends_cvc(stem: &str) -> bool {
    let b = stem.as_bytes();
    let n = b.len();
    if n < 3 {
        return false;
    }
    let last = b[n - 1];
    is_consonant(b, n - 3)
        && !is_consonant(b, n - 2)
        && is_consonant(b, n - 1)
        && last != b'w'
        && last != b'x'
        && last != b'y'
}

fn replace_suffix(word: &mut String, suffix: &str, replacement: &str, min_measure: Option<usize>) -> bool {
    if !word.ends_with(suffix) {
        return false;
    }
    let stem_len = word.len() - suffix.len();
    let stem = &word[..stem_len];
    if let Some(min_m) = min_measure {
        if measure(stem) <= min_m {
            return false;
        }
    }
    word.truncate(stem_len);
    word.push_str(replacement);
    true
}

/// Compact Porter-style English stemmer for literary text search and glossary normalization.
pub fn porter_stem(raw: &str) -> String {
    let cleaned = raw.trim().trim_matches('\'').to_ascii_lowercase();
    let mut w = cleaned.strip_suffix("'s").unwrap_or(&cleaned).to_string();

    if w.len() <= 2 || !w.is_ascii() {
        return w;
    }

    // Step 1a: Plurals
    if w.ends_with("sses") {
        w.truncate(w.len() - 2);
    } else if w.ends_with("ies") {
        w.truncate(w.len() - 2);
    } else if !w.ends_with("ss") && w.ends_with('s') {
        w.pop();
    }

    // Step 1b: Past & progressive participles
    let mut step1b_extra = false;
    if w.ends_with("eed") {
        let stem = &w[..w.len() - 3];
        if measure(stem) > 0 {
            w.truncate(w.len() - 1);
        }
    } else if w.ends_with("ed") {
        let stem_len = w.len() - 2;
        if has_vowel(&w[..stem_len]) {
            w.truncate(stem_len);
            step1b_extra = true;
        }
    } else if w.ends_with("ing") {
        let stem_len = w.len() - 3;
        if has_vowel(&w[..stem_len]) {
            w.truncate(stem_len);
            step1b_extra = true;
        }
    }

    if step1b_extra {
        if w.ends_with("at") || w.ends_with("bl") || w.ends_with("iz") {
            w.push('e');
        } else if ends_double_consonant(&w)
            && !w.ends_with('l')
            && !w.ends_with('s')
            && !w.ends_with('z')
        {
            w.pop();
        } else if measure(&w) == 1 && ends_cvc(&w) {
            w.push('e');
        }
    }

    // Step 1c: y -> i
    if w.ends_with('y') && w.len() > 2 && has_vowel(&w[..w.len() - 1]) {
        w.pop();
        w.push('i');
    }

    // Step 2: Common derivational suffixes
    let step2 = [
        ("ational", "ate"),
        ("tional", "tion"),
        ("enci", "ence"),
        ("anci", "ance"),
        ("izer", "ize"),
        ("abli", "able"),
        ("alli", "al"),
        ("entli", "ent"),
        ("eli", "e"),
        ("ousli", "ous"),
        ("ization", "ize"),
        ("ation", "ate"),
        ("ator", "ate"),
        ("alism", "al"),
        ("iveness", "ive"),
        ("fulness", "ful"),
        ("ousness", "ous"),
        ("aliti", "al"),
        ("iviti", "ive"),
        ("biliti", "ble"),
    ];
    for (suffix, repl) in step2 {
        if replace_suffix(&mut w, suffix, repl, Some(0)) {
            break;
        }
    }

    // Step 3: Additional suffixes
    let step3 = [
        ("icate", "ic"),
        ("ative", ""),
        ("alize", "al"),
        ("iciti", "ic"),
        ("ical", "ic"),
        ("ful", ""),
        ("ness", ""),
    ];
    for (suffix, repl) in step3 {
        if replace_suffix(&mut w, suffix, repl, Some(0)) {
            break;
        }
    }

    // Step 4: Trim residual Latinate endings when m > 1
    let step4 = [
        "ement", "ment", "ance", "ence", "able", "ible", "ant", "ent", "ism", "ate", "iti",
        "ous", "ive", "ize", "al", "er", "ic",
    ];
    let mut trimmed_step4 = false;
    for suffix in step4 {
        if replace_suffix(&mut w, suffix, "", Some(1)) {
            trimmed_step4 = true;
            break;
        }
    }
    if !trimmed_step4 && w.ends_with("ion") && w.len() > 4 {
        let stem = &w[..w.len() - 3];
        if measure(stem) > 1 && (stem.ends_with('s') || stem.ends_with('t')) {
            w.truncate(w.len() - 3);
        }
    }

    // Step 5a: Trailing silent 'e'
    if w.ends_with('e') {
        let stem = &w[..w.len() - 1];
        let m = measure(stem);
        if m > 1 || (m == 1 && !ends_cvc(stem)) {
            w.pop();
        }
    }

    w
}

impl SearchEngine {
    fn reset(&mut self) {
        self.docs.clear();
        self.postings.clear();
        self.total_tokens = 0;
        self.out_results.clear();
    }

    fn add_doc(&mut self, is_modern: bool, text: &str) -> u32 {
        let doc_id = self.docs.len() as u32;
        let tokens = tokenize(text);
        let len = tokens.len() as u32;

        let mut tf_map: HashMap<String, u32> = HashMap::new();
        for tok in tokens {
            let stemmed = porter_stem(&tok);
            if stemmed.is_empty() {
                continue;
            }
            *tf_map.entry(stemmed).or_insert(0) += 1;
        }

        for (term, tf) in tf_map {
            self.postings.entry(term).or_default().push((doc_id, tf));
        }

        self.total_tokens += u64::from(len);
        self.docs.push(IndexedDoc {
            doc_id,
            is_modern,
            len,
            lower_text: text.to_lowercase(),
        });
        doc_id
    }

    fn search(&mut self, query: &str, modern_only: bool, limit: usize) -> usize {
        self.out_results.clear();
        let trimmed = query.trim();
        if trimmed.len() < 2 || self.docs.is_empty() {
            return 0;
        }

        let needle = trimmed.to_lowercase();
        let q_tokens = tokenize(&needle);
        let total_docs = self.docs.len() as f64;
        let avgdl = (self.total_tokens as f64 / total_docs).max(1.0);
        let k1 = 1.2_f64;
        let b = 0.75_f64;

        let mut scores: HashMap<u32, f64> = HashMap::new();
        let mut seen_stems = HashSet::new();

        for raw_tok in &q_tokens {
            let stem = porter_stem(raw_tok);
            if stem.is_empty() || !seen_stems.insert(stem.clone()) {
                continue;
            }

            if let Some(list) = self.postings.get(&stem) {
                let df = list.len() as f64;
                let idf = (((total_docs - df + 0.5) / (df + 0.5)) + 1.0).ln();
                for &(doc_id, tf) in list {
                    let doc = &self.docs[doc_id as usize];
                    if modern_only && !doc.is_modern {
                        continue;
                    }
                    let dl = f64::from(doc.len).max(1.0);
                    let tf_f = f64::from(tf);
                    let denom = tf_f + k1 * (1.0 - b + b * (dl / avgdl));
                    let bm25 = idf * ((tf_f * (k1 + 1.0)) / denom);
                    *scores.entry(doc_id).or_insert(0.0) += bm25;
                }
            } else if raw_tok.len() >= 3 {
                // Prefix fallback so partial typing (e.g. "micha") finds matching terms
                for (indexed_term, list) in &self.postings {
                    if indexed_term.starts_with(raw_tok) || indexed_term.starts_with(&stem) {
                        let df = list.len() as f64;
                        let idf = (((total_docs - df + 0.5) / (df + 0.5)) + 1.0).ln() * 0.65;
                        for &(doc_id, tf) in list {
                            let doc = &self.docs[doc_id as usize];
                            if modern_only && !doc.is_modern {
                                continue;
                            }
                            let dl = f64::from(doc.len).max(1.0);
                            let tf_f = f64::from(tf);
                            let denom = tf_f + k1 * (1.0 - b + b * (dl / avgdl));
                            *scores.entry(doc_id).or_insert(0.0) +=
                                idf * ((tf_f * (k1 + 1.0)) / denom);
                        }
                    }
                }
            }
        }

        // Exact phrase / substring boost across candidates (or fallback scan when punctuation/substring differs)
        if scores.is_empty() {
            for doc in &self.docs {
                if modern_only && !doc.is_modern {
                    continue;
                }
                if doc.lower_text.contains(&needle) {
                    scores.insert(doc.doc_id, 10.0);
                }
            }
        } else {
            for (doc_id, score) in scores.iter_mut() {
                let doc = &self.docs[*doc_id as usize];
                if doc.lower_text.contains(&needle) {
                    *score += 8.0;
                }
            }
        }

        let mut ranked: Vec<(u32, f64)> = scores.into_iter().collect();
        ranked.sort_by(|a, b| {
            b.1.partial_cmp(&a.1)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| a.0.cmp(&b.0))
        });

        let capped = ranked.len().min(limit);
        self.out_results.reserve(capped * 2);
        for (doc_id, score) in ranked.into_iter().take(capped) {
            self.out_results.push(doc_id);
            let milli = (score.max(0.0) * 1000.0).round() as u32;
            self.out_results.push(milli);
        }
        capped
    }
}

unsafe fn read_utf8<'a>(ptr: *const u8, len: usize) -> &'a str {
    if ptr.is_null() || len == 0 {
        return "";
    }
    let bytes = slice::from_raw_parts(ptr, len);
    std::str::from_utf8(bytes).unwrap_or("")
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        drop(Vec::from_raw_parts(ptr, 0, len));
    }
}

#[no_mangle]
pub extern "C" fn reset_index() {
    with_engine(|e| e.reset());
}

#[no_mangle]
pub unsafe extern "C" fn add_document(is_modern: u32, text_ptr: *const u8, text_len: usize) -> u32 {
    let text = read_utf8(text_ptr, text_len);
    with_engine(|e| e.add_doc(is_modern != 0, text))
}

#[no_mangle]
pub unsafe extern "C" fn search_bm25(
    query_ptr: *const u8,
    query_len: usize,
    modern_only: u32,
    limit: u32,
) -> usize {
    let query = read_utf8(query_ptr, query_len);
    with_engine(|e| e.search(query, modern_only != 0, limit as usize))
}

#[no_mangle]
pub extern "C" fn results_u32_ptr() -> *const u32 {
    with_engine(|e| e.out_results.as_ptr())
}

#[no_mangle]
pub unsafe extern "C" fn stem_word(word_ptr: *const u8, word_len: usize) -> usize {
    let word = read_utf8(word_ptr, word_len);
    let stemmed = porter_stem(word);
    with_engine(|e| {
        e.out_bytes.clear();
        e.out_bytes.extend_from_slice(stemmed.as_bytes());
        e.out_bytes.len()
    })
}

#[no_mangle]
pub extern "C" fn out_bytes_ptr() -> *const u8 {
    with_engine(|e| e.out_bytes.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stems_literary_inflections() {
        assert_eq!(porter_stem("vexations"), "vexat");
        assert_eq!(porter_stem("delighted"), "delight");
        assert_eq!(porter_stem("acknowledging"), "acknowledg");
        assert_eq!(porter_stem("universally"), "univers");
        assert_eq!(porter_stem("fortifications"), "fortif");
    }

    #[test]
    fn bm25_ranks_exact_phrase_and_stemmed_matches() {
        let mut engine = SearchEngine::default();
        let d0 = engine.add_doc(false, "My dear Mr. Bennet, have you heard that Netherfield Park is let at last?");
        let d1 = engine.add_doc(false, "They are all to be returned before Michaelmas, she whispered.");
        let d2 = engine.add_doc(true, "A wealthy man must be acknowledging a neighborhood fortune.");

        let count = engine.search("Michaelmas", false, 10);
        assert_eq!(count, 1);
        assert_eq!(engine.out_results[0], d1);

        let stemmed_count = engine.search("acknowledge", false, 10);
        assert_eq!(stemmed_count, 1);
        assert_eq!(engine.out_results[0], d2);

        let modern_filtered = engine.search("Netherfield", true, 10);
        assert_eq!(modern_filtered, 0);
        assert_ne!(d0, d2);
    }
}
