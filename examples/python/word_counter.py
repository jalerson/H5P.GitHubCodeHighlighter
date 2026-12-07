"""Counts the most frequent words in a text."""

import re
from collections import Counter

TEXT = """
A distributed system is a collection of independent computers
that appears to its users as a single coherent system.
In a distributed system, computers communicate by passing messages.
"""

STOPWORDS = {"a", "is", "of", "that", "to", "its", "as", "in", "by"}


def words(text: str) -> list[str]:
    """Extracts lowercase words, ignoring punctuation and stopwords."""
    tokens = re.findall(r"\w+", text.lower())
    return [token for token in tokens if token not in STOPWORDS]


def most_frequent(text: str, limit: int = 5) -> list[tuple[str, int]]:
    return Counter(words(text)).most_common(limit)


if __name__ == "__main__":
    for rank, (word, count) in enumerate(most_frequent(TEXT), start=1):
        print(f"{rank}. {word:<15} {count}")
