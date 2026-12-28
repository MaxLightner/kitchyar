import { test } from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {
  STYLE_FAMILIES, STYLE_TONES, STYLE_RESEARCH_REFERENCES, PRESET_GALLERY_METADATA,
  getPresetGalleryMetadata, getStyleResearchReferences,
} from './styleGalleryCatalog.ts';

test('seven style families with a single light and dark group', () => {
  assert.equal(STYLE_FAMILIES.length, 7);
  assert.deepEqual(STYLE_TONES.map(tone => tone.id), ['light', 'dark']);
  assert.equal(new Set(STYLE_FAMILIES.map(family => family.id)).size, 7);
  for (const family of STYLE_FAMILIES) {
    for (const tone of STYLE_TONES) {
      assert.ok(getStyleResearchReferences(family.id, tone.id).length >= 2);
    }
  }
});

test('research metadata only contains linked, non-executable observations', () => {
  assert.equal(STYLE_RESEARCH_REFERENCES.length, 51);
  assert.equal(new Set(STYLE_RESEARCH_REFERENCES.map(reference => reference.id)).size, 51);
  for (const reference of STYLE_RESEARCH_REFERENCES) {
    assert.equal(reference.referenceOnly, true);
    assert.ok(reference.sourceUrl.startsWith('https://'));
    assert.ok(reference.imageUrl.startsWith('https://'));assert.ok(existsSync('public/assets/style-research/'+reference.id+'.webp'),reference.id);
    assert.ok(reference.materialInterpretation);
    assert.equal(getPresetGalleryMetadata(reference.id), undefined);
  }
});

test('legacy presets retain stable IDs and are explicitly classified', () => {
  assert.equal(Object.keys(PRESET_GALLERY_METADATA).length, 9);
  assert.equal(Object.values(PRESET_GALLERY_METADATA).filter(metadata => !metadata.referenceOnly).length, 8);
  assert.equal(getPresetGalleryMetadata('reference-cream')?.family, 'stepped');
  assert.equal(getPresetGalleryMetadata('reference-grey')?.family, 'stepped');
  assert.equal(getPresetGalleryMetadata('reference-classic')?.referenceOnly, true);
  assert.equal(getPresetGalleryMetadata('unknown'), undefined);
});
