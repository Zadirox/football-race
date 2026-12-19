# Winter Art Direction · Audio provenance

The four Scout office assets in `public/sounds/winter-scout` are original, deterministic PCM synthesis rendered for FootballRace, then encoded as Ogg Vorbis (24 kHz, FFmpeg/libvorbis quality 4). No third-party samples or recordings were used. The low office voices are nonverbal formant textures, not identifiable speakers, recordings or spoken dialogue. No extra attribution or third-party media license applies. The assets are intended for inclusion and redistribution with this FootballRace handoff.

| Asset | Function | Duration |
| --- | --- | --- |
| office-murmur.ogg | quiet spatial room loop, three indistinct layers | 24 s, stereo |
| dossier-folder.ogg | a folder moving on a desk | 0.56 s, mono |
| dossier-paper.ogg | a pulse of changing pages | 0.71 s, mono |
| dossier-stamp.ogg | stamp and contact with the desktop | 0.53 s, mono |

Reproduce with Python + NumPy + SciPy:
`python tools/render_scout_office.py /tmp/fr-scout-output`.
Then for each generated WAV:
`ffmpeg -i FILE.wav -c:a libvorbis -q:a 4 FILE.ogg`.

Source asset peaks measured after decoding at −11.8 dBFS (room) and −6.5 to −7.1 dBFS (Foley). Runtime uses additional trims and existing user SFX controls. The Racer sound file is unchanged, with a scene-local −4 dB gain trim. Map music uses the existing playlist and deck; original ordinary pack media is untouched.
