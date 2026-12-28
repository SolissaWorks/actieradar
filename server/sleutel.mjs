// Haalt de kale sleutel uit het geheim, ook als het hele testcommando van Cloudflare is geplakt. Toont de sleutel nooit in het logboek.
const s = process.env.CLOUDFLARE_API_TOKEN || '', m = /Bearer\s+([\w-]{30,})/.exec(s) || /(?:^|\s)["']?([\w-]{30,})["']?(?:\s|$)/.exec(s);
if (!m) { console.error('In het geheim CLOUDFLARE_API_TOKEN staat geen sleutel. Plak alleen de sleutel zelf.'); process.exit(1) }
process.stdout.write(m[1]);
