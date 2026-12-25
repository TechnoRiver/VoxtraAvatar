# Voxtra Avatar

**An offline singing avatar that performs your songs in the browser.**

Give Voxtra Avatar a recording and watch a portrait sing along. The avatar shapes sustained vowels, closes its lips for consonants, and relaxes between phrases. Add an isolated vocal track to guide the mouth through a busy arrangement while the audience hears the full mix.

Everything runs locally in desktop Chrome or Edge. No account, API key, or server is required.

![Voxtra Avatar performing Honest Ending with the current lyric highlighted below the portrait](docs/Player.png)



## The Partridge and the Hunter's Net (Storytelling) 
Enhanced lip-sync accuracy for spoken-word audio.

https://github.com/user-attachments/assets/abc21718-7074-4cdf-a228-4bda963c786a

## My Heart, My Own (Song)
Syncing a song requires both the original audio track and its isolated vocal stems.

**Record Current Performance** - Click to produce frame-by-frame Neural HQ recording of the full song. 

https://github.com/user-attachments/assets/391e74aa-da80-4168-b0c2-8d21f0faa3ad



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
