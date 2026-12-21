/* Regenerate the collapsed hotspot photo previews after updating the hotspot data. */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const photoEntry = read('index.html').match(/const speciesImages=(\{[^\n]+\});/);
if (!photoEntry) throw new Error('Could not read the species photo catalog.');
const photos = JSON.parse(photoEntry[1]);
const sites = JSON.parse(read('data/summary.json'));
const taxa = [];
const photoIds = new Map();
const threshold = 0.1;

function preview(species, all) {
  const score = bird => all ? bird.overallProb : bird.contribution;
  return species.filter(bird => {
    const taxon = bird.taxonName || bird.name.replace(/ \(exotic\)$/, '');
    const weight = all ? 1 : bird.rarity;
    return photos[taxon] && (score(bird) > threshold || bird.monthly?.some(chance => chance * weight > threshold));
  }).sort((a,b) => score(b) - score(a) || a.name.localeCompare(b.name))
    .slice(0,3).map(bird => {
      const taxon = bird.taxonName || bird.name.replace(/ \(exotic\)$/, '');
      if (!photoIds.has(taxon)) {
        photoIds.set(taxon,taxa.length);
        taxa.push(taxon);
      }
      return photoIds.get(taxon);
    });
}

const hotspots = Object.fromEntries(sites.map(site => {
  const species = JSON.parse(read('data/hotspots/'+site.id+'.json'));
  return [site.id,[preview(species,false),preview(species,true)]];
}));
fs.writeFileSync(path.join(root,'data/hotspot-previews.json'),JSON.stringify({taxa,hotspots})+'\n');
