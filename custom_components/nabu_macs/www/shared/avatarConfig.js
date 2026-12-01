import { bounded } from './emotions.js';
import { getCharacter } from './characterRegistry.js';
export function normalizeAvatarConfig(c={}) {
    return { character:getCharacter(c.character).id, light_intensity:bounded(c.light_intensity,1,.2,3) };
}
