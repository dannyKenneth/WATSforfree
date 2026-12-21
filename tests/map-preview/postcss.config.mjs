import path from 'node:path';
import config from '../../postcss.config.mjs';
const previewConfig = {
  ...config,
  plugins:{...config.plugins,'@tailwindcss/postcss':{base:path.resolve(process.env.INIT_CWD || process.cwd())}},
};
export default previewConfig;
