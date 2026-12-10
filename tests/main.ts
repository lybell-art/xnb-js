import './core.test.ts';
import './files.test.ts';
import './serialization.test.ts';
import './readers.test.ts';
import './plugins.test.ts';
import './real-assets.test.ts';
import './decompression.test.ts';
import './utilities.test.ts';

import { runTests } from './harness.ts';

await runTests();
