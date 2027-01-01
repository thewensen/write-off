import { expect, test } from 'vitest'
import { WORDS } from '../src/data/words'
import { Keys } from '../src/ui/keys'
test('a key can be moved, two actions never share one, and the words follow', () => {
  const k = new Keys(); k.bind('KeyE', 'KeyG'); expect(k.action('KeyG')).toBe('KeyE'); expect(k.action('KeyE')).toBe('')
  expect(k.words(WORDS).board).toBe('press G to board'); k.bind('KeyQ', 'KeyG'); expect(k.action('KeyG')).toBe('KeyQ'); expect(k.action('KeyQ')).toBe('KeyE')
  const again = new Keys(k.save()); expect(again.action('KeyG')).toBe('KeyQ'); expect(new Keys('{broken').action('KeyE')).toBe('KeyE'); expect(k.action('Digit1')).toBe('Digit1')
})
test('an action added later never lands on a key that is already taken', () => {
  const k = new Keys('{"KeyQ":"KeyV"}'); expect(k.action('KeyV')).toBe('KeyQ'); expect(k.key('KeyV')).not.toBe('KeyV'); expect(k.action(k.key('KeyV'))).toBe('KeyV')
})
