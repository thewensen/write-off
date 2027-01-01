/** Names the recording of a line. Change the words and the name changes too, so an old recording is never played under new words. */
export function lineId(who: string, text: string) {
  let h = 0x811c9dc5
  text = text.replace(/: \d+ in cash/, '') // a sum nobody could record in advance; it is only written
  for (const c of `${who}:${text}`) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0
  return h.toString(36)
}
