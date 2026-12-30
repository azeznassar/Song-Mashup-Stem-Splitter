# Song Mashup & Stem Splitter

**Split songs into stems, find their key and BPM, and mix them together.**

Song Mashup & Stem Splitter separates a song into vocals, drums, bass and melody using AI. You can change the key and speed, loop a section on the beat, or put one song's vocals over another's instrumental, then save the result as MP3 or WAV.

Everything runs in your browser. There's no account and nothing to install, and your songs are never uploaded.

https://azeznassar.github.io/Song-Splitter/

![Song Mashup & Stem Splitter with a looped part](screenshots/dark.png)

## What it does

- Splits a song into vocals, drums, bass and melody
- Finds the key, Camelot code and BPM, and shows which keys mix well with it
- Changes the key and speed separately, while the song plays
- Loops any part: drag across the waveform, and it snaps to the beat. Save the loop as a WAV that repeats without a gap and carries its tempo, for music software
- Folds the songs list away, or widens it, so the tracks get the space they need
- Zooms in on the timeline, down to single beats
- Plays a click on the beat, with a higher click at the start of each bar
- Puts the vocals of one song over the instrumental of another, matched in beat and key
- Plays the instrumental, a cappella, drums or melody on their own
- Mutes, solos and sets the volume of each stem, on a timeline with bar numbers and level meters
- Saves one stem, all stems in a ZIP, or your own mix, as MP3 or WAV at the key and speed you chose. MP3s carry the title, key and BPM inside the file
- Lists the key and BPM of many songs at once: drop several files or a folder, sort the list and save it as CSV
- Splits a whole list in one go, and keeps finished songs in your browser so they reopen straight away
- Remembers each song's mix: volumes, mutes, key, speed, loop and borrowed vocals
- Works on phones, and has a light mode

![A list of songs with their key and BPM](screenshots/songs.png)

![Vocals from one song over the instrumental of another](screenshots/mashup.png)

| Light mode | Phone |
|---|---|
| <img src="screenshots/light.png" width="560" alt="Light mode"> | <img src="screenshots/phone.png" width="220" alt="Phone layout"> |

## Good to know

- The first song downloads about 50 to 65 MB of models and software. The browser normally keeps the models after that.
- Splitting a full song usually takes a few minutes, depending on your computer. Chrome and Edge can also use the graphics card. Safari uses the processor only.
- Splitting needs about 1.6 GB of free memory for each processor core it uses. Phones use one core, and older phones may not manage it.
- **Highest** quality downloads another 48 MB, needs about 4 GB of free memory and is much slower.
- When you drop several songs, they are all checked for key and BPM. Each one is split into stems when you open it, or press **Split all** to do them one after another. Keep the page open while it works.
- Saved songs take up space in your browser, about 170 MB for a 4-minute song. Remove them from the list at any time. Clearing your browser's data removes them too.
- MP3s are saved at 256 kbit/s, about a fifth of the size of WAV. Choose WAV to keep full quality for more editing.
- Changing the key leaves the drums at their original pitch, because shifted drums sound unnatural.
- Key and BPM are estimates. BPM can come out at half or double the real tempo, and one click corrects it.

## Files

| Path | What it is |
|---|---|
| `index.html` | The page, its styles and most of the code |
| `js/` | Stem splitting, beat detection, key and speed changes, saved songs, and file saving |
| `models/` | The AI models, in ONNX format |
| `vendor/` | ONNX Runtime Web, which runs the models, the Signalsmith Stretch engine, the MP3 encoder and the font |
| `demo/` | The demo song and its stems |
| `licenses/` | Licences for the work this is built on |

## Credits

- Stems: [SCNet](https://github.com/starrytong/SCNet), with weights from [Music-Source-Separation-Training](https://github.com/ZFTurbo/Music-Source-Separation-Training), converted with [@audio/neural-separate](https://www.npmjs.com/package/@audio/neural-separate) (all MIT)
- BPM: [Beat This!](https://github.com/CPJKU/beat_this), using the ONNX file from [beat_this_cpp](https://github.com/mosynthkey/beat_this_cpp) (both MIT)
- Key: profiles by Albrecht and Shanahan (2013), tuned with the [POP909 dataset](https://github.com/music-x-lab/POP909-Dataset) (MIT)
- Key and speed changes: [Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch) (MIT)
- MP3 files: [LAME](https://lame.sourceforge.io), through [lamejs](https://github.com/shijinyu/lamejs) (LGPL)
- Font: [Barlow](https://github.com/jpt/barlow) (OFL)
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT)
- Demo song: an excerpt of [Let's Go Fishin'](https://freemusicarchive.org/music/Karissa_Hobbs/Age_of_Flowers/09_Lets_Go_Fishin) by Karissa Hobbs, split into stems, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). **Non-commercial use only**, so replace the files in `demo/` before any commercial use.
