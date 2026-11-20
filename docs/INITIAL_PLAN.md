# Build a desktop-first guitar songwriting notebook

## Goal

Build a web app where I can save a musical idea, record the exact guitar shapes I played, and see how each chord relates to the key. The main workflow is creating an idea, drawing a shape on a fretboard to identify the chord and see its harmonic context, then adding it to the progression. I can add playing notes and reopen the idea later to play it again.

## Decisions for the first version

- [ ] **Access across devices.** Is it enough to move ideas between browsers using JSON export and import, or should the same notebook open on multiple devices automatically? The current plan stores ideas in one browser profile. Docker Compose can make the app easy to run on another machine, while shared ideas would need a shared data store.
- [ ] **Song structure.** Is one ordered progression per idea enough, or do you need named sections such as verse and chorus? If sections are needed, decide whether each can have its own notes and key. This affects the editor layout and save format.
- [ ] **Tuning and capo.** Is standard tuning with no capo enough, or do you write with alternate tunings or a capo often enough to need them from the start? If the editor tracks a capo, decide whether chord names and Roman numerals should use the sounding key or the shapes you play. For example, a C shape played with a capo at fret 2 sounds as D.
- [ ] **Automatic roles in minor keys.** Should suggestions be limited to natural minor, or should they include the major `V` and dominant `V7` commonly used in minor keys? In A minor, that determines whether `E` and `E7` get an automatic role or need a manual entry.

## 1. Set up the notebook workspace

- Inspect the repository and follow its existing stack and conventions. For an empty repo, use Vite, React, and TypeScript.
- Build a two-column desktop layout with saved ideas in the left sidebar and the selected idea in the main workspace.
- Support creating, opening, renaming, and deleting ideas. Each idea has a title, plain-text notes, an optional key, and an ordered list of chords.
- Autosave to browser storage using a versioned data format. Show a save status that reflects whether the write succeeded.

## 2. Build the chord progression editor

- Show each chord as a card with its name, chord diagram, and role when available. Open the selected chord’s editor beside the progression so the surrounding chords stay visible.
- Support adding, editing, duplicating, removing, and reordering chords.
- Use standard tuning, ordered from low E to high E. Store the chord name and six string positions separately.
- Support both a clickable fretboard and text entry. Accept `x32000` and spaced input such as `x x 10 12 12 10`. Use `x` for muted strings and `0` for open strings.
- Keep the text input and fretboard in sync. Show an appropriate starting fret on diagrams for shapes higher up the neck. Label each string and make the editor operable by keyboard.

## 3. Build the fretboard visualiser

- Open the visualiser from the current idea and reuse the editor’s fretboard and text input. Start with muted strings. Click a fret or open string to mark a note, or use the keyboard. Allow one position per string and let the user mute a string again.
- Show the sounding note names and update the chord suggestions as the shape changes. Detect common triads, seventh chords, and major sixth chords, including inversions. Show plausible alternatives if the same notes fit more than one chord. Let the user choose a suggestion or type a name. If the notes do not match a supported chord, explain that a name can be entered manually.
- Show the selected chord name’s Roman numeral in the idea’s key when the role is supported. Show when a recognized chord falls outside the supported diatonic roles for that key. If the idea has no key, list compatible major and minor keys and their roles under the same analysis rules. For example, `Cmaj7` can be `Imaj7` in C major and `IVmaj7` in G major. Leave the idea’s key for the user to set.
- Use **Add to progression** to append the chosen name and exact six-string shape to the current idea. Previewing and editing a shape in the visualiser leaves saved chords alone. The added chord uses the same autosave and role rules as other progression entries.

## 4. Add key and chord roles

- Let the user choose an optional major or minor key.
- Suggest Roman numerals for common diatonic triads and seventh chords using the chord name, whether suggested or entered manually, and the selected key. Share these rules with the visualiser. Leave the automatic role blank on saved chords that fall outside the supported rules.
- Let the user enter a manual role, such as `iv (borrowed)`, and reset it to the automatic suggestion. Recalculate suggestions when the chord name or key changes. Give manual roles priority until the user resets them.

## 5. Add backup and restore

- Export all ideas as versioned JSON and support importing that format.
- Validate the entire file before saving the import. Merge imported ideas into the notebook and give any incoming idea with a conflicting ID a new ID.
- Give the user a clear result for successful and invalid imports.

## Acceptance checks

- Open the visualiser in an idea set to C major. Draw `x32000` and verify it suggests `Cmaj7` with the role `Imaj7`. Confirm the progression updates only after clicking **Add to progression**, then reload and check that the name and exact shape were saved.
- In a separate idea with the key blank, draw `x32000` and verify the visualiser shows C major and G major as possible contexts. Draw `x02010` and verify `Am7` and `C6/A` are offered as alternatives, then choose `Am7`. For a shape with only one sounding note, verify a name can still be entered manually.
- Complete the C major idea with `Cmaj7 → Am7 → Fmaj7 → Fm` using `x32000`, `x02010`, `xx3210`, and `xx3111`. Add a note about how to play it.
- Confirm that the first three chords suggest `Imaj7`, `vi7`, and `IVmaj7`. Enter `iv (borrowed)` for Fm and verify it survives a reload.
- Verify that a higher-fret shape displays correctly and that switching between text and fretboard input preserves all six string positions.
- Create a separate idea with the key left blank. Reorder its chords, restart the browser, and verify that the order and notes persist.
- Export the notebook, import it into a fresh browser profile, and verify that the restored ideas match. Check that an invalid import displays an error.
- Run the project’s available lint, type, test, and build checks. Report what was verified and any remaining limitations.
