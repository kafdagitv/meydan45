import { useEffect, useState } from 'react';
import { SERVER, photoUrl } from './connection.js';
import builtIn from './topics.json';

const covers = new Set(builtIn.map((t) => t.id));
let current = builtIn;

/** Derlemeyle gelen liste hemen gösterilir, sunucu uyanınca güncel listeyle değişir. */
export function useTopics(online = true) {
  const [topics, setTopics] = useState(current);
  useEffect(() => {
    if (!online) return;
    fetch(`${SERVER}/api/info`).then((r) => r.json()).then((i) => { current = i.topics; setTopics(current); }).catch(() => {});
  }, [online]);
  return topics;
}

export const coverSources = (t) => [covers.has(t.id) && `/kapak/${t.id}.webp`, t.cover && photoUrl(t.cover)].filter(Boolean);

const ORDER = ['Özel', 'Kültür ve Tarih', 'Dünya', 'Doğa', 'Günlük Hayat', 'Makine ve Teknoloji'];
const rank = (g) => (ORDER.indexOf(g) + 1 || 99);
export const groupsOf = (topics) => [...new Set(topics.map((t) => t.group ?? 'Diğer'))].sort((a, b) => rank(a) - rank(b));
