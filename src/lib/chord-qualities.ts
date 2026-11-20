type StackedQuality = 'major7' | 'minor7' | 'dominant7' | 'minorMajor7' | 'halfDim7'

export type ChordFamily = 'triads' | 'sevenths' | 'suspended' | 'added' | 'extensions' | 'altered'

export type ChordDefinition = {
  suffix: string
  intervals: readonly number[]
  family?: ChordFamily
  aliases?: readonly string[]
  optional?: readonly number[]
  markers?: Readonly<Partial<Record<number, string>>>
  roman?: string
  base?: 'major' | 'minor' | 'triad' | 'minorOrDominant7' | StackedQuality
}

const families: Record<StackedQuality, { intervals: number[]; prefix: string; roman: string; alias: string }> = {
  major7: { intervals: [0, 4, 7, 11], prefix: 'maj', roman: 'maj', alias: 'M' },
  minor7: { intervals: [0, 3, 7, 10], prefix: 'm', roman: '', alias: 'min' },
  dominant7: { intervals: [0, 4, 7, 10], prefix: '', roman: '', alias: 'dom' },
  minorMajor7: { intervals: [0, 3, 7, 11], prefix: 'mMaj', roman: 'maj', alias: 'mM' },
  halfDim7: { intervals: [0, 3, 6, 10], prefix: 'm', roman: 'ø', alias: 'min' },
}

function extended(base: StackedQuality, level: 9 | 11 | 13, sharp11 = false): ChordDefinition {
  const family = families[base]
  const extra = [2, ...(level >= 11 ? [sharp11 ? 6 : 5] : []), ...(level === 13 ? [9] : [])]
  const alteration = base === 'halfDim7' ? 'b5' : sharp11 ? '#11' : ''
  const aliases = [`${family.alias}${level}${alteration}`]
  if (base === 'major7') aliases.push(`Δ${level}${alteration}`)
  return {
    suffix: `${family.prefix}${level}${alteration}`,
    intervals: [...family.intervals, ...extra],
    optional: [...(base === 'halfDim7' ? [] : [7]), ...extra.slice(0, -1).filter((interval) => !sharp11 || interval !== 6)],
    markers: { 2: '9', ...(level >= 11 ? (sharp11 ? { 6: '♯11' } : { 5: '11' }) : {}), ...(level === 13 ? { 9: '13' } : {}) },
    aliases,
    roman: `${family.roman}${level}${sharp11 ? '♯11' : ''}`,
    base,
    family: 'extensions',
  }
}

const definitions = {
  major: { suffix: '', intervals: [0, 4, 7], aliases: ['maj', 'M'], family: 'triads' },
  minor: { suffix: 'm', intervals: [0, 3, 7], aliases: ['min', '-'], family: 'triads' },
  dim: { suffix: 'dim', intervals: [0, 3, 6], aliases: ['°', 'o'], family: 'triads' },
  aug: { suffix: 'aug', intervals: [0, 4, 8], aliases: ['+'], family: 'triads' },
  sus2: { suffix: 'sus2', intervals: [0, 2, 7], base: 'triad', roman: 'sus2', family: 'suspended' },
  sus4: { suffix: 'sus4', intervals: [0, 5, 7], aliases: ['sus'], base: 'triad', roman: 'sus4', family: 'suspended' },
  major7: { suffix: 'maj7', intervals: families.major7.intervals, aliases: ['M7', 'Δ', 'Δ7'], family: 'sevenths' },
  minor7: { suffix: 'm7', intervals: families.minor7.intervals, aliases: ['min7', '-7'], family: 'sevenths' },
  dominant7: { suffix: '7', intervals: families.dominant7.intervals, aliases: ['dom7'], family: 'sevenths' },
  halfDim7: { suffix: 'm7b5', intervals: families.halfDim7.intervals, aliases: ['ø', 'ø7', 'min7b5'], family: 'sevenths' },
  dim7: { suffix: 'dim7', intervals: [0, 3, 6, 9], aliases: ['°7', 'o7'], markers: { 9: '♭♭7' }, family: 'sevenths' },
  minorMajor7: { suffix: 'mMaj7', intervals: families.minorMajor7.intervals, aliases: ['m(maj7)', 'mM7', 'minmaj7'], family: 'sevenths' },
  aug7: { suffix: 'aug7', intervals: [0, 4, 8, 10], aliases: ['+7', '7#5'], base: 'dominant7', roman: '7♯5', family: 'altered' },
  augMajor7: { suffix: 'augMaj7', intervals: [0, 4, 8, 11], aliases: ['maj7#5', '+maj7'], base: 'major7', roman: 'maj7♯5', family: 'altered' },
  major6: { suffix: '6', intervals: [0, 4, 7, 9], aliases: ['maj6', 'M6'], base: 'major', roman: '6', family: 'added' },
  minor6: { suffix: 'm6', intervals: [0, 3, 7, 9], aliases: ['min6', '-6'], base: 'minor', roman: '6', family: 'added' },
  power: { suffix: '5', intervals: [0, 7], base: 'triad', roman: '5' },
  add9: { suffix: 'add9', intervals: [0, 4, 7, 2], aliases: ['add2'], base: 'major', roman: 'add9', markers: { 2: '9' }, family: 'added' },
  minorAdd9: { suffix: 'madd9', intervals: [0, 3, 7, 2], aliases: ['madd2', 'minadd9'], base: 'minor', roman: 'add9', markers: { 2: '9' }, family: 'added' },
  add11: { suffix: 'add11', intervals: [0, 4, 7, 5], aliases: ['add4'], base: 'major', roman: 'add11', markers: { 5: '11' }, family: 'added' },
  minorAdd11: { suffix: 'madd11', intervals: [0, 3, 7, 5], aliases: ['madd4', 'minadd11'], base: 'minor', roman: 'add11', markers: { 5: '11' }, family: 'added' },
  major69: { suffix: '6/9', intervals: [0, 4, 7, 9, 2], aliases: ['69', '6add9'], optional: [7], base: 'major', roman: '6/9', markers: { 2: '9' }, family: 'added' },
  minor69: { suffix: 'm6/9', intervals: [0, 3, 7, 9, 2], aliases: ['m69', 'm6add9'], optional: [7], base: 'minor', roman: '6/9', markers: { 2: '9' }, family: 'added' },
  major9: extended('major7', 9),
  major11: extended('major7', 11),
  major13: extended('major7', 13),
  major13Sharp11: extended('major7', 13, true),
  minor9: extended('minor7', 9),
  minor11: extended('minor7', 11),
  minor13: extended('minor7', 13),
  dominant9: extended('dominant7', 9),
  dominant11: extended('dominant7', 11),
  dominant13: extended('dominant7', 13),
  dominant13Sharp11: extended('dominant7', 13, true),
  minorMajor9: extended('minorMajor7', 9),
  minorMajor11: extended('minorMajor7', 11),
  minorMajor13: extended('minorMajor7', 13),
  halfDim9: extended('halfDim7', 9),
  halfDim11: extended('halfDim7', 11),
  dominant7sus2: { suffix: '7sus2', intervals: [0, 2, 7, 10], base: 'minorOrDominant7', roman: '7sus2', family: 'suspended' },
  dominant7sus4: { suffix: '7sus4', intervals: [0, 5, 7, 10], aliases: ['7sus', 'sus47'], base: 'minorOrDominant7', roman: '7sus4', family: 'suspended' },
  dominant9sus4: { suffix: '9sus4', intervals: [0, 5, 7, 10, 2], optional: [7], aliases: ['9sus'], base: 'minorOrDominant7', roman: '9sus4', markers: { 2: '9' }, family: 'suspended' },
  dominant13sus4: { suffix: '13sus4', intervals: [0, 5, 7, 10, 2, 9], optional: [7, 2], aliases: ['13sus'], base: 'minorOrDominant7', roman: '13sus4', markers: { 2: '9', 9: '13' }, family: 'suspended' },
  dominant7Flat5: { suffix: '7b5', intervals: [0, 4, 6, 10], base: 'dominant7', roman: '7♭5', family: 'altered' },
  dominant7Flat9: { suffix: '7b9', intervals: [0, 4, 7, 10, 1], optional: [7], base: 'dominant7', roman: '7♭9', markers: { 1: '♭9' }, family: 'altered' },
  dominant7Sharp9: { suffix: '7#9', intervals: [0, 4, 7, 10, 3], optional: [7], base: 'dominant7', roman: '7♯9', markers: { 3: '♯9' }, family: 'altered' },
  dominant7Sharp11: { suffix: '7#11', intervals: [0, 4, 7, 10, 6], optional: [7], base: 'dominant7', roman: '7♯11', markers: { 6: '♯11' }, family: 'altered' },
  dominant7Flat13: { suffix: '7b13', intervals: [0, 4, 7, 10, 8], optional: [7], base: 'dominant7', roman: '7♭13', markers: { 8: '♭13' }, family: 'altered' },
  major7Sharp11: { suffix: 'maj7#11', intervals: [0, 4, 7, 11, 6], optional: [7], aliases: ['M7#11'], base: 'major7', roman: 'maj7♯11', markers: { 6: '♯11' }, family: 'altered' },
  major9Sharp11: { suffix: 'maj9#11', intervals: [0, 4, 7, 11, 2, 6], optional: [7], aliases: ['M9#11'], base: 'major7', roman: 'maj9♯11', markers: { 2: '9', 6: '♯11' }, family: 'extensions' },
  dominant9Sharp11: { suffix: '9#11', intervals: [0, 4, 7, 10, 2, 6], optional: [7], base: 'dominant7', roman: '9♯11', markers: { 2: '9', 6: '♯11' }, family: 'extensions' },
} satisfies Record<string, ChordDefinition>

export type Quality = keyof typeof definitions
export const qualities = (Object.keys(definitions) as Quality[]).map((quality) => ({
  quality,
  ...chordDefinition(quality),
}))

export function chordDefinition(quality: Quality): ChordDefinition {
  return definitions[quality]
}
