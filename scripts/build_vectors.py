"""Build public/name-vectors.json (v1): per-name vectors used by the adaptive order.

v1 = multilingual-e5-small embedding of the bare name (PCA to 48d) blended with
shape features (ending, length, popularity tier, first letter). v2 can embed
"name + meaning descriptor" instead: swap EMBED_TEXT and re-run; the app only
reads the output file.

Needs: pip install sentence-transformers numpy. Run from the repo root.
"""
import json, numpy as np
from collections import Counter
from sentence_transformers import SentenceTransformer

W_SEM, W_END, W_LEN, W_TIER, W_START = 0.60, 0.45, 0.20, 0.20, 0.15
PCA_DIM = 48
names = json.load(open('public/names.json'))['names']
EMBED_TEXT = lambda n: 'query: ' + n['name']  # v2: name + transliteration + meaning descriptor

E = SentenceTransformer('intfloat/multilingual-e5-small', device='cpu').encode(
    [EMBED_TEXT(n) for n in names], normalize_embeddings=True, show_progress_bar=False)
E = E - E.mean(0)
U, S, Vt = np.linalg.svd(E, full_matrices=False)
P = E @ Vt[:PCA_DIM].T

def unit(M):
    return M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9)

def onehot(keys):
    vocab = sorted(set(keys)); idx = {k: i for i, k in enumerate(vocab)}
    M = np.zeros((len(keys), len(vocab)))
    for r, k in enumerate(keys): M[r, idx[k]] = 1
    return M

ends = [n['name'][-2:] for n in names]
top = {e for e, c in Counter(ends).most_common(40)}
end2 = onehot([e if e in top else n['name'][-1:] for e, n in zip(ends, names)])
ln = onehot([min(len(n['name']), 7) for n in names])
tier = onehot([n['popularityTier'] for n in names])
start = onehot([n['letter'] for n in names])
blocks = [(P, W_SEM), (end2, W_END), (ln, W_LEN), (tier, W_TIER), (start, W_START)]
V = np.hstack([unit(B - B.mean(0)) * w for B, w in blocks])
V = unit(V)
Q = np.round(V * 127).astype(int)
json.dump({'dim': int(V.shape[1]), 'ids': [n['id'] for n in names], 'v': Q.tolist()},
          open('public/name-vectors.json', 'w'), separators=(',', ':'))
print(V.shape)
