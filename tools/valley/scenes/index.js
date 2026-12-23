// Every scene the player knows, in the order they are packed. start: where a loop is first joined; from and to: the part that repeats.
import { clips as think } from './think.js';
import { clips as search } from './search.js';
import { clips as web } from './web.js';
import { clips as forge } from './forge.js';
import { clips as magic } from './magic.js';
import { clips as helpers } from './helpers.js';
import { clips as fail } from './fail.js';
import { clips as needs } from './needs.js';
import { clips as lights } from './lights.js';
import { clips as camp } from './camp.js';
import { clips as full } from './full.js';
import { clips as run } from './run.js';

export const CLIPS = [...think, ...search, ...web, ...forge, ...magic, ...helpers, ...fail, ...needs, ...lights, ...camp, ...full, ...run];
export { PACKS } from './helpers.js';
