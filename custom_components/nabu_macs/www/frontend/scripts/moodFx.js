/**
 * Mood FX
 * -------
 * Applies explicit mood changes without any timed sleep sequence.
 */

import { importWithVersion } from "./importHandler.js";

const { createDebugger } = await importWithVersion("../../shared/debugger.js");
const debug = createDebugger(import.meta.url);


const { MOODS } = await importWithVersion('../../shared/emotions.js');

const getMoodParam = () => {
	return new URLSearchParams(globalThis.location?.search || "").get("mood") || "idle";
};

export function createMoodFx({ onMoodChange } = {}) {
	let notifyMoodChange = typeof onMoodChange === "function" ? onMoodChange : () => {};

	let baseMood = "idle";

	const setMood = (value) => {
		const v=(value??'').toString().trim().toLowerCase();
		notifyMoodChange(MOODS.includes(v)?v:'idle');
	};


	const setBaseMood = (nextMood) => {
		const value = (nextMood ?? "idle").toString().trim().toLowerCase();
		baseMood = MOODS.includes(value) ? value : "idle";
		setMood(baseMood);
	};

	const setBaseMoodFromQuery = () => {
		setBaseMood(getMoodParam());
	};

	return {
		setPaused: () => {},
		dispose: () => { notifyMoodChange = () => {}; },
		setBaseMood,
		setBaseMoodFromQuery,
		setOnMoodChange: (handler) => {
			notifyMoodChange = typeof handler === "function" ? handler : () => {};
		}
	};
}

debug("Mood Effects Ready");
