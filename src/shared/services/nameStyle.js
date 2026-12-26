import { cleanNameStyle } from '../utils/dubNames';
import { storage } from './storage';

// Which names this device shows for the characters a dub renamed
// (utils/dubNames.js): 'english' unless somebody picked 'japanese' on the My
// List screen. Not in PRESERVED_KEYS: a crash reset costs one tap.
const NAME_STYLE_KEY = 'aniarcade_name_style';

export const readNameStyle = () => cleanNameStyle(storage.getItem(NAME_STYLE_KEY));
export const writeNameStyle = (style) => storage.setItem(NAME_STYLE_KEY, cleanNameStyle(style));
