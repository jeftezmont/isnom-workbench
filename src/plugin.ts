import streamDeck from "@elgato/streamdeck";

import { ClockDial } from "./clockdial.js";
import { MatrixDial } from "./matrixdial.js";
import { PlaylistsDial, UpNextDial } from "./lists.js";
import { Dial, Love, Next, NowPlayingKey, PlayPause, Previous, Shuffle } from "./actions.js";

for (const a of [new PlayPause(), new Next(), new Previous(), new Shuffle(), new Love(), new NowPlayingKey(), new Dial(), new UpNextDial(), new PlaylistsDial(), new ClockDial(), new MatrixDial()]) {
	streamDeck.actions.registerAction(a);
}

void streamDeck.connect();
