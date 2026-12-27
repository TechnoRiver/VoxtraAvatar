# Voxtra Avatar 1.01 - Lip Sync App


Voxtra Avatar makes a portrait speak or sing along with your recording. Load a WAV or MP3 and the app works out which sounds it hears and when they occur. Try saying “moon” slowly. The avatar brings its lips together for the “m,” rounds them for the “oo,” then relaxes as the word ends.

For a song, you can add the lyrics and a separate recording of just the singer, called a vocal stem. Voxtra Avatar lines up that voice with the full song so the mouth follows the singer even when the drums are loud. If the singer stretches “moon” over several notes, the lips stay rounded as the pitch changes. You still hear the full mix.

**Runs offline in desktop Chrome or Edge.** No account, API key, or server is required.

![Voxtra Avatar performing Honest Ending with the current lyric highlighted below the portrait](https://raw.githubusercontent.com/TechnoRiver/VoxtraAvatar/main/docs/Player.png)

## Watch the lip sync

### Storytelling · The Partridge and the Hunter’s Net

Enhanced lip-sync accuracy for spoken-word audio.

https://github.com/user-attachments/assets/abc21718-7074-4cdf-a228-4bda963c786a

### Singing · My Heart, My Own

Syncing a song requires both the original audio track and its isolated vocal stems.

**Record Current Performance** - Click to produce frame-by-frame Neural HQ recording of the full song.

https://github.com/user-attachments/assets/391e74aa-da80-4168-b0c2-8d21f0faa3ad

## Phase 8 singing update

The five performances use fresh lyric and vocal-stem alignment. The singer holds vowels across pitch changes, prepares consonants and transitions out of sustained notes. Pitch and vocal intensity are measured separately. The speech path is unchanged.

[See how the singing controls work](docs/SINGING.md#phase-8-singing-performance) · [Review the results](docs/PLAYBACK.md)

## Try a song

1. Download and extract the repository ZIP, or clone the repository.
2. Open [START.html](START.html) from the extracted folder in Chrome or Edge.
3. Click **Play** to hear *Honest Ending*. Jump to **0:45** to see the chorus with synchronized lyrics.

Use the menu beside **Play** to switch to *Click Bait (Remix)*, *My Heart, My Own*, *Not On Our Time*, or *Where To, What’s Next*. The **Lyrics** button toggles the words below the portrait. The player highlights a whole line when individual word timing is uncertain.

## Animate your own song

1. Under **Animate from audio**, choose your finished song as a WAV or MP3.
2. Open **Transcript, lyrics and vocal stem**. If you have an isolated lead vocal from the same take, add it here. Voxtra Avatar aligns the stem to the mix and displays the timing adjustment.
3. Choose **English** or **Mandarin**. For English, paste the lyrics to help with difficult passages. For Mandarin, supply Chinese characters or spaced Pinyin. You can also load a timed `.lrc` file.
4. Select **Animate & play**. Drag the portrait to reframe it, scroll to zoom, or double-click to restore the singer close-up.

**Tip:** Start with a short section that includes a held note and a pause. If the mouth follows the instruments during the pause, try a cleaner vocal stem or timed lyrics. Either one enables singing motion automatically.

## How the avatar sings

The motion model uses the sounds around each moment to prepare for the next syllable. It controls the jaw, lip rounding, mouth corners, cheeks, and teeth through 26 facial controls. You can adjust expression, head movement, and hair motion separately.

The player uses a lightweight preview. During frame-by-frame export, **Neural HQ** and **Neural Ultra** refine the lips and surrounding facial detail. The portrait supports subtle turns and expressions. It works best with one lead singer facing the camera.

## Save or share a performance

| Goal | What to choose |
| --- | --- |
| Make a music video | Under **Recording and rendering**, try **Neural HQ**, **1080p**, and **60 fps**. Choose **Record current performance** to export WebM. |
| Replace the background in a video editor | Select **Chroma green** before recording. |
| Keep the original stereo mix | Choose **Record from audio** with the original stereo file and a frame-by-frame rate. |
| Reopen a performance without analyzing it again | Choose **Save VoxtraML with audio**. The `.voxtraml` file includes the motion and a 24 kHz mono WAV. |
| Save audio separately | Choose **Save WAV**, or **Save MP3** after recording a video. |

The five demos play their original stereo mixes. Their synchronized lyrics stay in the player and are excluded from recorded video.

## Documentation

- [Singing and vocal alignment](docs/SINGING.md)
- [Recording and rendering](docs/RECORDING.md)
- [Demo playback and synchronization checks](docs/PLAYBACK.md)
- [Motion model, training, and limitations](tools/singer/README.md)
- [VoxtraML 1.0 project format](SPECIFICATION.md)

## License and media

The project code is released under the [MIT License](LICENSE). See the bundled notices for third-party components. The package includes full songs, lyrics, and portrait artwork. Check the permissions for those assets before redistributing them.
