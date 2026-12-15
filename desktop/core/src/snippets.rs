use serde::{Deserialize, Serialize};

/// Saying the trigger on its own types the text, with no model involved.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Snippet {
    pub trigger: String,
    pub text: String,
}

fn normalize(value: &str) -> String {
    value
        .chars()
        .map(|c| if c.is_alphanumeric() { c.to_lowercase().next().unwrap_or(c) } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn match_snippet<'a>(spoken: &str, snippets: &'a [Snippet]) -> Option<&'a Snippet> {
    let said = normalize(spoken);
    if said.is_empty() {
        return None;
    }
    snippets.iter().find(|s| {
        let trigger = normalize(&s.trigger);
        !trigger.is_empty() && (said == trigger || said == format!("insert {trigger}"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_ignoring_case_and_punctuation() {
        let snippets = vec![Snippet { trigger: "My account details".into(), text: "GTBank 0123".into() }];
        assert_eq!(match_snippet("my account details.", &snippets).map(|s| s.text.as_str()), Some("GTBank 0123"));
        assert!(match_snippet("Insert my account details", &snippets).is_some());
        assert!(match_snippet("send my account details to Ada", &snippets).is_none());
    }
}
