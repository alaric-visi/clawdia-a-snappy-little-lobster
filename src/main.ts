// Must come first: it configures three.js before any colours are created.
import './three-setup';

import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import './styles.css';

import { startAquarium } from './app';
import { getUi } from './ui';

startAquarium(getUi());
