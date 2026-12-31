/** What is different about a planet. `law` is the whole rule in one line. The other four are said as you learn it: seen, used, twisted, tested. */
export type RuleId = 'light' | 'loud' | 'static' | 'day' | 'magnet' | 'echo'
export interface Rule { id: RuleId; name: string; law: string; seen: string; used: string; twist: string; test: string; gravity: number }
export const RULES: Record<RuleId, Rule> = {
  light: { id: 'light', name: 'Light', law: 'You weigh very little. So does everybody you shoot.', gravity: 6.5,
    seen: 'Gravity here was entered as an estimate. Those boxes are still waiting to land.', used: 'There is a chest on the roof. Shoot at the ground and you go up.', twist: 'They have noticed that they can jump as well.', test: 'Stay off the ground. They aim badly at things that float.' },
  loud: { id: 'loud', name: 'Loud', law: 'Gunfire brings burrowers. They bite whoever is loudest.', gravity: 17,
    seen: 'That man fired once. Now look at the ground.', used: 'That horn is louder than you are. Switch it on and stand somewhere else.', twist: 'Two of them now. They do not coordinate. Be quiet, or be moving.', test: 'Let the others do the shooting. The burrowers are not on a side.' },
  static: { id: 'static', name: 'Static', law: 'Storms electrify the puddles. Shock guns do it whenever you like.', gravity: 16,
    seen: 'When the sky hums, stand somewhere dry.', used: 'They are standing in water. The storm is nearly here. I would simply wait.', twist: 'The dry ground is taken. Somebody has read the forecast.', test: 'Fight where it is wet, but not when it is wet. Listen for the hum.' },
  day: { id: 'day', name: 'Short day', law: 'Night comes every four minutes, and the skitters with it. They hate lamps.', gravity: 17,
    seen: 'The day here is four minutes long. The lamp by the pad is not decoration.', used: 'Stay near the lamp and they cannot come in. You can shoot out.', twist: 'These people have put their lamp out. They did not read the leaflet.', test: 'Night in a moment. Finish quickly, or finish near a lamp.' },
  magnet: { id: 'magnet', name: 'Magnetic', law: 'Bullets bend towards the pylons. The dots show you where they go.', gravity: 16,
    seen: 'Watch the drops of light go round that pylon. Bullets do the same.', used: 'There is a man behind that wall. The pylon will introduce you.', twist: 'They know about the pylon as well. Being behind a wall is no longer being behind a wall.', test: 'Aim beside things. It will feel wrong and it will work.' },
  echo: { id: 'echo', name: 'Echo', law: 'The dead get up once, unless you repossess something from the body.', gravity: 17,
    seen: 'He is dead. Please keep watching.', used: 'Take something from the body before it remembers itself.', twist: 'Several at once. You can only carry one thing. Choose who stays down.', test: 'Robbing them first also works. A person with nothing has nothing to come back for.' },
}
