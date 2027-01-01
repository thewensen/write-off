import type { PlanetDef } from './planets'

/** Somebody lost this and asked for it back. The Engine printed it anyway. */
export interface Claim { id: string; name: string; /** The person's own words, on a tape. */ tape: string[]; /** What the machine got wrong. */ remark: string; souvenir: string; /** Which sets of colours suit it. */ suits: number[] }
export const CLAIMS: Claim[] = [
  { id: 'lake', name: 'Biscuit Lake', tape: ['I lost a lake. My father taught me to row on it. The dog came too.', 'I do not need the whole lake. I would take the bit by the jetty.'], remark: 'The Engine printed every lake it could and named them after the dog.', souvenir: 'a small oar', suits: [0, 2, 6] },
  { id: 'orchard', name: 'The Orchard, Twice', tape: ['Sixteen trees. My mother planted one for each year she stayed.', 'The fourth one never fruited. She watered it anyway. Please include it.'], remark: 'One tree has blue apples. I believe the form ran out of red.', souvenir: 'a blue apple', suits: [2, 4, 7] },
  { id: 'lighthouse', name: 'Aunt Vess’s Light', tape: ['It was a lighthouse. There was no sea near it. My aunt simply liked ships.', 'She kept it lit for forty years in case one got very lost.'], remark: 'Two ships have landed beside it. Both of them were very lost.', souvenir: 'a spare lamp', suits: [1, 3, 5] },
  { id: 'piano', name: 'One Piano, Upright', tape: ['It was only ever a small piano. It had one bad key.', 'My wife played it badly every night. I would like to hear it badly again.'], remark: 'She left the size box empty, so the Engine used its imagination.', souvenir: 'the bad key', suits: [3, 5, 7] },
  { id: 'wedding', name: 'The Ninth of June', tape: ['We had the chairs out. We had the cake. Then the sirens began.', 'I am not asking for the day. I am asking for the ten minutes before.'], remark: 'It has printed the ten minutes. It prints them again every morning.', souvenir: 'a sugar flower', suits: [4, 1, 6] },
  { id: 'school', name: 'Room Four', tape: ['I taught in room four for thirty-one years. I know every name.', 'I still call the register. It takes eleven minutes. Nobody is late.'], remark: 'The bell works. I have asked it to stop, out of respect.', souvenir: 'a stub of chalk', suits: [2, 5, 0] },
  { id: 'train', name: 'The 8:14', tape: ['I was late for the train. That is why I am here to make this claim.', 'Everybody else was on time.'], remark: 'It leaves at 8:14. It has nowhere to go, so it does not.', souvenir: 'a used ticket', suits: [5, 3, 1] },
  { id: 'shop', name: 'Pol’s, Open Late', tape: ['It sold batteries, soup and birthday cards. That is all a town needs.', 'Pol let people pay on Friday. I still owe him for soup.'], remark: 'The till holds one note. It says "Friday".', souvenir: 'a tin of soup', suits: [6, 4, 0] },
  { id: 'snow', name: 'The First Snow', tape: ['It snowed once where I lived. Once, in my whole life.', 'We built three of them. By lunch we only had the hats.'], remark: 'The Engine did not know they melt. I have decided not to tell it.', souvenir: 'a very small hat', suits: [8] },
  { id: 'swing', name: 'Four Swings', tape: ['There were four of us and four swings. That matters. Write down four.', 'I am the one who moved away.'], remark: 'It printed four. It has never once printed three.', souvenir: 'a swing chain link', suits: [0, 4, 7] },
  { id: 'boat', name: 'The Unfinished Boat', tape: ['My brother was building a boat in the yard. We lived nowhere near water.', 'He said the water would come round eventually. He was right, in the end.'], remark: 'It is still not finished. I looked for the plans. He never drew any.', souvenir: 'a brass hinge', suits: [6, 1, 3] },
  { id: 'stars', name: 'A Good View of Everything', tape: ['We could see your company’s office from the telescope. It was quite pretty.', 'We saw the light go on. We thought it was a new star.'], remark: 'I was not asked to comment on this one. I notice that I want to.', souvenir: 'a cracked lens', suits: [3, 5, 8] },
]

type Colors = PlanetDef['colors']
/** Nine sets of colours. `biome` picks the trees and rocks that go with them. */
export const PALETTES: { biome: number; colors: Colors }[] = [
  { biome: 0, colors: { low: 0xd9b36c, mid: 0xc98d4b, high: 0xf0dcae, rock: 0x8a5a44, sea: 0x3f8fb5, sky: 0x9fd0d8, leaf: 0x4f8a5b } },
  { biome: 1, colors: { low: 0xb8a4c9, mid: 0x8f77ad, high: 0xf2e6f0, rock: 0x5b4a72, sea: 0xd46a7e, sky: 0xe6b7c4, leaf: 0xe0a13c } },
  { biome: 0, colors: { low: 0x948c5c, mid: 0x6d6c46, high: 0xc9bd92, rock: 0x6d6a58, sea: 0x3a86a8, sky: 0xa9d6e6, leaf: 0xc8562f } },
  { biome: 1, colors: { low: 0x6f7f96, mid: 0x4c5a74, high: 0xc3cfda, rock: 0x39435a, sea: 0x2b9a94, sky: 0xf0a86a, leaf: 0xd8c24a } },
  { biome: 1, colors: { low: 0xe8b7a0, mid: 0xcf8276, high: 0xf8e4cf, rock: 0x8c4f55, sea: 0x4aa7a2, sky: 0xf6d5b0, leaf: 0x6f9a6a } },
  { biome: 0, colors: { low: 0x86706a, mid: 0x5f4a4c, high: 0xd8b98f, rock: 0x3c3136, sea: 0xe0762f, sky: 0xd98d6b, leaf: 0x9fae4e } },
  { biome: 0, colors: { low: 0xcfa87c, mid: 0xab7c54, high: 0xe8d4b0, rock: 0xa06a3c, sea: 0x2fa0a8, sky: 0x8fcfe0, leaf: 0x2f7f6a } },
  { biome: 1, colors: { low: 0x74a99a, mid: 0x4d857d, high: 0xd4ead2, rock: 0x37585a, sea: 0xb0588a, sky: 0xbfe0c8, leaf: 0xe88a5a } },
  { biome: 0, colors: { low: 0xe4ecf2, mid: 0xb4c6d6, high: 0xffffff, rock: 0x64788c, sea: 0x5fb4d4, sky: 0xc4dcf0, leaf: 0x3f7a78, ice: true } },
]

export type JobId = 'raid' | 'heist' | 'hunt' | 'holdout' | 'foreclosure'
export const JOBS: Record<JobId, { name: string; site: string; ask: string; place: string }> = {
  raid: { name: 'Raid', site: 'camp', ask: 'Clear a camp. Loudly, or not.', place: 'The camp' },
  heist: { name: 'Heist', site: 'office', ask: 'Carry a safe to the ship. It is heavy and they want it.', place: 'Claims office' },
  hunt: { name: 'Hunt', site: 'mark-graves', ask: 'Find somebody with a name, and take their gun.', place: 'Vehicle cemetery' },
  holdout: { name: 'Holdout', site: 'yard', ask: 'Defend a drill while it works.', place: 'Drill site' },
  foreclosure: { name: 'Foreclosure', site: 'street', ask: 'Loot a street while the planet is being deleted.', place: 'Foreclosed street' },
}
/** Who lives on a planet. The list is the order in which they turn up: a small fight takes the first few. */
export const OUTFITS: Record<string, { side: 'gang' | 'company'; name: string; list: string[] }> = {
  doorstep: { side: 'gang', name: 'Doorstep', list: ['rusher', 'longshot', 'rusher', 'doorman', 'rusher', 'longshot', 'doorman+', 'rusher+'] },
  stampede: { side: 'gang', name: 'Doorstep', list: ['rusher', 'rusher+', 'rusher', 'rusher', 'doorman', 'rusher+', 'rusher', 'rusher'] },
  rooftops: { side: 'gang', name: 'Doorstep', list: ['longshot', 'doorman', 'longshot', 'rusher', 'longshot', 'doorman', 'longshot+', 'rusher'] },
  doors: { side: 'gang', name: 'Doorstep', list: ['doorman', 'rusher', 'doorman', 'doorman+', 'longshot', 'rusher', 'doorman', 'doorman+'] },
  office: { side: 'company', name: 'company', list: ['clerk', 'longshot', 'clerk', 'notary', 'clerk', 'bailiff', 'clerk', 'clerk'] },
  audit: { side: 'company', name: 'company', list: ['clerk', 'notary', 'clerk', 'clerk', 'clerk', 'longshot', 'clerk', 'notary'] },
  eviction: { side: 'company', name: 'company', list: ['clerk', 'doorman+', 'clerk', 'bailiff', 'clerk', 'notary', 'doorman', 'clerk'] },
  hired: { side: 'company', name: 'company', list: ['rusher', 'clerk', 'rusher', 'notary', 'longshot', 'doorman', 'clerk', 'rusher+'] },
}
/** How people build, see art/builders.ts. 'scrap' is the way of the first planets. */
export const STYLES = ['timber', 'brick', 'can', 'canvas', 'adobe', 'scrap'] as const

/** People worth hunting. */
export const WANTED: { name: string; kind: 'rusher' | 'doorman' | 'longshot' | 'bailiff'; about: string; last: string }[] = [
  { name: 'Uncle Refund', kind: 'rusher', about: 'He returns things. Usually at speed, and to the wrong person.', last: 'No receipt, no Refund.' },
  { name: 'Marguerite Two-Doors', kind: 'doorman', about: 'She had two doors. Somebody took one. She has not forgotten.', last: 'Take it, then. It never closed properly.' },
  { name: 'The Honest Surveyor', kind: 'longshot', about: 'He measures the distance out loud before he fires. It is a courtesy.', last: 'A little closer than I estimated.' },
  { name: 'Deputy Overtime', kind: 'bailiff', about: 'It was told to stop working nine years ago. It asked for that in writing.', last: 'Shift. Ended.' },
  { name: 'Little Consequence', kind: 'rusher', about: 'Very small, very fast, and tired of the jokes. Please do not make one.', last: 'Say it. Everybody says it.' },
  { name: 'Aunt Claws', kind: 'doorman', about: 'She adds conditions to everything. I admire the penmanship.', last: 'Subject to... terms.' },
  { name: 'Quiet Bertrand', kind: 'longshot', about: 'Nobody has heard him coming. Several people have heard him leaving.', last: 'Oh. There you are.' },
]
export const PLACE_NAMES: Record<string, string> = { lake: 'The jetty', orchard: 'The orchard', lighthouse: 'The lighthouse', piano: 'The piano', wedding: 'The wedding', school: 'Room four', train: 'The platform', shop: 'Pol’s shop', snow: 'The snowmen', swing: 'The playground', boat: 'The boatyard', stars: 'The observatory' }
