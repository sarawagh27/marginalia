import type { AmbientSound } from '../sync/storage'

type RoomSound = Exclude<AmbientSound, 'off'>

export const ROOM_SOUNDS: Record<RoomSound, { label: string; scene: string }> = {
  rain: { label: 'Rain', scene: 'Rain against the window, coming and going.' },
  storm: { label: 'Storm', scene: 'Steady rain, with thunder a long way off.' },
  hearth: { label: 'Hearth', scene: 'A low fire that pops now and then.' },
  library: { label: 'Clock', scene: 'A quiet study and one patient clock.' },
  sea: { label: 'Shore', scene: 'Waves pulling at a pebble beach.' },
  nocturne: { label: 'Nocturne', scene: 'Chopin, Op. 9 No. 2, on solo piano.' },
  prelude: { label: 'Prelude', scene: 'Chopin, Op. 28 No. 13, on solo piano.' },
  aria: { label: 'Aria', scene: 'Bach’s Goldberg Aria, played by Kimiko Ishizaka.' },
}

/** The sound that suits each book, and why. Keep these free of spoilers. */
export const BOOK_SOUNDS: Record<string, { sound: RoomSound; why: string }> = {
  'pride-and-prejudice': { sound: 'hearth', why: 'A drawing room at Longbourn, after dinner.' },
  'white-nights': { sound: 'rain', why: 'A Petersburg window, late and wide awake.' },
  'crime-and-punishment': { sound: 'library', why: 'A small room, and too much time to think.' },
  'dorian-gray': { sound: 'library', why: 'An elegant room where time seems to stand still.' },
  frankenstein: { sound: 'storm', why: 'It began one stormy summer by Lake Geneva.' },
  'alice-in-wonderland': { sound: 'library', why: 'Somewhere, the White Rabbit is running late.' },
  'sherlock-holmes': { sound: 'hearth', why: 'The fire is lit at 221B Baker Street.' },
  'romeo-and-juliet': { sound: 'hearth', why: 'Torchlight at the Capulets’ feast.' },
  'the-great-gatsby': { sound: 'sea', why: 'Across the bay, a green light.' },
  'the-awakening': { sound: 'sea', why: 'The Gulf is never far away on Grand Isle.' },
  'jane-eyre': { sound: 'rain', why: 'No possibility of taking a walk today.' },
  'the-metamorphosis': { sound: 'rain', why: 'Raindrops on the pane, as on that first morning.' },
  macbeth: { sound: 'storm', why: 'In thunder, lightning, or in rain?' },
  dracula: { sound: 'storm', why: 'The road to the castle, in bad weather.' },
  'wuthering-heights': { sound: 'storm', why: 'The weather is up on the moors.' },
  'notes-from-underground': { sound: 'rain', why: 'A damp corner of St Petersburg.' },
  'the-brothers-karamazov': { sound: 'library', why: 'A quiet cell, and a long conversation.' },
  'the-odyssey': { sound: 'sea', why: 'A long way home by water.' },
  'great-expectations': { sound: 'hearth', why: 'The forge is warm. The marshes are not.' },
  hamlet: { sound: 'storm', why: 'A bitter cold night on the castle wall.' },
}
