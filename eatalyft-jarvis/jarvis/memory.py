"""
Long-term vector memory using FAISS + sentence-transformers.
Falls back gracefully if dependencies are not installed.
"""

import json
import logging
import os
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

MEMORY_DIR = Path(os.getenv("MEMORY_DIR", "/tmp/jarvis_memory"))
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
TOP_K = int(os.getenv("MEMORY_TOP_K", "5"))


class VectorMemory:
    """FAISS-backed long-term memory store per user."""

    def __init__(self) -> None:
        self._index: Any = None
        self._texts: list[str] = []
        self._model: Any = None
        MEMORY_DIR.mkdir(parents=True, exist_ok=True)
        self._available = self._try_init()

    def _try_init(self) -> bool:
        try:
            from sentence_transformers import SentenceTransformer  # type: ignore
            import faiss  # type: ignore

            self._model = SentenceTransformer(EMBEDDING_MODEL)
            dim = self._model.get_sentence_embedding_dimension()
            self._index = faiss.IndexFlatL2(dim)
            logger.info("VectorMemory initialized (dim=%d)", dim)
            return True
        except ImportError:
            logger.warning(
                "sentence-transformers / faiss-cpu not installed — long-term memory disabled"
            )
            return False
        except Exception as exc:
            logger.error("VectorMemory init error: %s", exc)
            return False

    def add(self, text: str) -> None:
        """Embed and store a text chunk in the FAISS index."""
        if not self._available:
            return
        try:
            import numpy as np  # type: ignore

            vec = self._model.encode([text])
            self._index.add(np.array(vec, dtype="float32"))
            self._texts.append(text)
        except Exception as exc:
            logger.error("VectorMemory.add error: %s", exc)

    def search(self, query: str, k: int = TOP_K) -> list[str]:
        """Return the k most semantically similar stored texts.

        Args:
            query: The query string to embed and search.
            k:     Number of results to return.

        Returns:
            A list of matching text strings (may be shorter than k).
        """
        if not self._available or not self._texts:
            return []
        try:
            import numpy as np  # type: ignore

            vec = self._model.encode([query])
            distances, indices = self._index.search(
                np.array(vec, dtype="float32"), min(k, len(self._texts))
            )
            return [self._texts[i] for i in indices[0] if i < len(self._texts)]
        except Exception as exc:
            logger.error("VectorMemory.search error: %s", exc)
            return []
