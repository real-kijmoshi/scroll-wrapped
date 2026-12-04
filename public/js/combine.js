"use strict";
/* Łączenie eksportów z TikToka i Instagrama w jedno podsumowanie.
   Każda pozycja dostaje znacznik platformy (pf), dzięki czemu da się policzyć podział
   między aplikacjami, a sesje są liczone wspólnie (przeskok z TikToka na Instagram
   bez przerwy to nadal jedna sesja scrollowania). */
function mergeData(T, I){
  const tag = (arr, pf) => { for (const x of arr || []) x.pf = pf; return arr || []; };
  const D = {
    platform:'both', username: T.username || I.username || null, dms:{},
    igTopics: I.igTopics || [], storyLikes: I.storyLikes || [], postsSeen: I.postsSeen || [],
    ads: I.ads || [], own: I.own || [], unfollowed: I.unfollowed || [],
  };
  for (const k of ['watch', 'likes', 'favs', 'searches', 'shares', 'comments', 'following', 'followers', 'posts'])
    D[k] = tag(T[k], 'tiktok').concat(tag(I[k], 'instagram'));
  // wiadomości: „ja” jest inne w każdej aplikacji, więc zaznaczamy to przy każdej wiadomości
  for (const [src, pf] of [[T, 'tiktok'], [I, 'instagram']]){
    for (const [name, arr] of Object.entries(src.dms || {})){
      for (const m of arr){ m.mine = m.from.toLowerCase() === src.me; m.pf = pf; }
      D.dms[name] = (D.dms[name] || []).concat(arr);
    }
  }
  D.me = null;
  return D;
}
