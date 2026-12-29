# Guitar Notes

A local-first songwriting notebook for guitar chord shapes, progressions, and playing notes.

## Run with Docker Compose

```sh
docker compose up --build
```

Open [localhost:8080](http://localhost:8080).

## Run for development

Use Node.js 24 LTS.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Local cloud development

Use the [Floci setup](docs/CLOUD_INFRA.md#local-development) to run the backend with the optional Docker Compose `local` profile. Local accounts use test usernames, passwords and confirmation code `123456`.

## Sign in to an AWS notebook

Follow the [AWS and Terraform setup](docs/CLOUD_INFRA.md) to enable the **Sign in** button. Without cloud configuration the app continues to work in browser-only mode.

For **Continue with Google**, follow the [optional Google OAuth setup](docs/CLOUD_INFRA.md#google-sign-in). Google sign-in and password sign-in create separate notebooks.

1. Open [localhost:8080](http://localhost:8080) or [localhost:5173](http://localhost:5173).
2. Choose **Sign in**, then **Create account**. Enter your email and password, then confirm with the code sent to your email.
3. Sign in to open your account's notebook. To bring in existing ideas, choose **Copy browser ideas** in the empty workspace or under your username. The original browser notebook stays on this device.
4. Wait for **Cloud synced** before closing the tab. Sign out under your username to reopen the browser notebook.

Email and Google sign-in persist for up to 30 days in this browser, including after closing a tab. Sign out before leaving a shared device. Clearing site cookies also ends automatic sign-in. Unsynced drafts still belong to the current tab.

A second browser can open the same account. Reload to fetch new edits. If another session saves first, choose **Keep both** to retain differing ideas as separate copies or **Use cloud version** to discard your draft. **Export draft** downloads a JSON backup before you decide.

## Use the notebook

Create an idea, choose a key if you have one, and open the fretboard visualiser. Click a position or type six positions from the 6th to the 1st string. Use `x` for mute and `0` for open, as in `x32000`. Separate positions with spaces for frets above 9, as in `x x 10 12 12 10`. In the fretboard, use the arrow keys to move and Enter or Space to select a position.

Use **Tuning** to select a preset or enter six open-string notes with octaves, from the 6th to the 1st string. For example, Drop D is `D2 A2 D3 G3 B3 E4`. The tuning applies to the whole idea and updates the fretboard labels and chord suggestions. Retuning can change how existing shapes sound. Their fret positions, names, and roles stay as recorded.

Choose a suggested chord or enter your own name, then add it to the progression. Select a progression card to edit, duplicate, remove, or move it. A manual role takes priority until you reset it. The example becomes part of your notebook when you edit it.

With a key selected, open **Diatonic chords** below the progression and filter by chord type. In C major, **Sevenths** includes Cmaj7, Fmaj7, and G7, and **Suspended** includes Csus2 and G7sus4. Minor keys also show the harmonic-minor dominant when it fits the chosen type, such as E7 or E7♭9 in A minor. **Borrowed chords to try** uses the same filters within parallel source scales. The analysis also looks for secondary dominants, as in D9 → G in C major.

Chord detection covers power chords, sixths and 6/9 chords, added notes, suspended chords, and extended and altered sevenths such as maj9, m11, 13, and 7♭9. Expanded voicings can omit some tones, such as the perfect fifth and lower extensions, to fit the guitar.

Choose a diatonic or borrowed chord, or select **Find voicings** after entering or identifying a chord in the visualiser or chord editor. Use **Chord variation** to try other qualities on the same root. The options follow the selected key or the source scale you opened from. Select a fingering to preview it on the full fretboard and use **Play chord** to hear it before applying it.

**Find voicings** starts with predefined shapes in standard tuning. Select **Explore more voicings** for generated shapes, including in alternate tunings and for chords with no predefined grip. [chords-db catalog](https://github.com/tombatossals/chords-db) · [MIT license](public/licenses/chords-db.txt)

Use **Transpose −1 / +1** to move the current shape by one semitone within frets 0–24. The chord editor updates the name when it recognises the edited shape. Use **Marker labels** to view fret numbers, chord degrees, or note names. The sidebar toggle beside **Notebook** gives the fretboard more room.

Use **♯ / ♭** to choose how notes and chord suggestions are spelled. Sharps are selected by default. Use **Play chord** to hear the current fingering through the built-in synth.

Signed-out ideas autosave in the current browser profile and site address. Use **Export JSON** and **Import JSON** to back up or move ideas between browsers. Import adds to the existing notebook and assigns fresh IDs when needed. Version 1 notebooks and backups load in standard tuning.

Each idea supports one progression and 24 frets. For minor keys, automatic roles cover natural minor plus dominant chords that fit harmonic minor.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```
