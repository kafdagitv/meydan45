// Antrenman rekorları yalnızca bu telefonda/tarayıcıda durur.
const key = (topicId) => `m45:rekor:${topicId}`;
export function best(topicId) {
  try { return Number(localStorage.getItem(key(topicId))) || 0; } catch { return 0; }
}
export function saveBest(topicId, score) {
  try { if (score > best(topicId)) localStorage.setItem(key(topicId), String(score)); } catch { /* depolama kapalı */ }
}
