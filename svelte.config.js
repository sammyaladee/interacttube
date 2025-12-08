import adapter from '@sveltejs/adapter-netlify';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		adapter: adapter({
			// Optional: Configure the adapter
			edge: false, // Set to true if you want to use Netlify Edge Functions
			split: false // Set to true to split your app into multiple functions
		})
	}
};

export default config;