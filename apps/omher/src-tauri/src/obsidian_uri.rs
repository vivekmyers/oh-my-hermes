// Read-only note navigation. No plugin actions, callbacks, absolute paths or extra parameters.
// Mirror src/lib/obsidianUri.ts; both suites exercise the same fixture.
pub(crate) fn allowed(url: &str) -> bool {
    if url.len() > 8192
        || !url.is_ascii()
        || url.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return false;
    }
    let Some((head, query)) = url.split_once('?') else {
        return false;
    };
    if !head.eq_ignore_ascii_case("obsidian://open") || query.contains('#') {
        return false;
    }
    let mut vault = None;
    let mut file = None;
    let mut pane_type = None;
    for pair in query.split('&') {
        let Some((key, raw)) = pair.split_once('=') else {
            return false;
        };
        let slot = match key {
            "vault" => &mut vault,
            "file" => &mut file,
            "paneType" => &mut pane_type,
            _ => return false,
        };
        if slot.is_some() {
            return false;
        }
        let Some(value) = decode(raw) else {
            return false;
        };
        if value.is_empty()
            || value
                .chars()
                .any(|c| c.is_control() || "\\:%?#".contains(c))
        {
            return false;
        }
        *slot = Some(value);
    }
    if pane_type.as_deref().is_some_and(|p| p != "tab") {
        return false;
    }
    match (vault, file) {
        (Some(v), Some(f)) => {
            !v.contains('/')
                && v != "."
                && v != ".."
                && f.split('/').all(|p| !p.is_empty() && p != "." && p != "..")
        }
        _ => false,
    }
}

fn decode(raw: &str) -> Option<String> {
    let mut bytes = Vec::with_capacity(raw.len());
    let mut input = raw.bytes();
    while let Some(b) = input.next() {
        bytes.push(match b {
            b'%' => {
                let hi = (input.next()? as char).to_digit(16)?;
                let lo = (input.next()? as char).to_digit(16)?;
                ((hi << 4) | lo) as u8
            }
            b'+' => b' ',
            _ => b,
        });
    }
    String::from_utf8(bytes).ok()
}

#[cfg(test)]
mod tests {
    #[test]
    fn note_navigation_policy() {
        let cases: Vec<(String, bool)> =
            serde_json::from_str(include_str!("../../src/lib/obsidianUri.cases.json")).unwrap();
        for (url, expected) in cases {
            assert_eq!(super::allowed(&url), expected, "{url}");
            if url.to_ascii_lowercase().starts_with("obsidian:") {
                assert_eq!(
                    crate::allowed_external(&url),
                    expected,
                    "native opener: {url}"
                );
            }
        }
    }
}
