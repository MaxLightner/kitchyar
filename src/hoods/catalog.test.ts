import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLIANCE_CATALOG,
  APPLIANCE_SECTIONS,
  getApplianceById,
  validateApplianceCatalog,
} from './catalog';

test('catalog includes 6 hoods, 6 refrigerators, 7 cooktops, 11 sinks, and 2 laundry appliances', () => {
  assert.equal(APPLIANCE_CATALOG.length, 32);
  assert.equal(APPLIANCE_SECTIONS.length, 5);
  assert.equal(
    APPLIANCE_CATALOG.filter((m) => m.category === 'hood').length,
    6,
  );
  assert.equal(
    APPLIANCE_CATALOG.filter((m) => m.category === 'fridge').length,
    6,
  );
  assert.equal(
    APPLIANCE_CATALOG.filter((m) => m.category === 'cooktop').length,
    7,
  );
  assert.equal(
    APPLIANCE_CATALOG.filter((m) => m.category === 'sink').length,
    11,
  );
  assert.equal(
    APPLIANCE_CATALOG.filter((m) => m.category === 'laundry').length,
    2,
  );
  assert.ok(getApplianceById('angled-dual-black'));
  assert.ok(getApplianceById('framed-rounded-black'));
  assert.ok(getApplianceById('sink-workstation-gunmetal'));
  assert.ok(getApplianceById('sink-corner-granite-brown'));
  assert.ok(getApplianceById('washer-frontload'));
  assert.ok(getApplianceById('dishwasher-freestanding'));
});

test('catalog passes integrity validation, cooktops support ignition, and laundry supports 3-color finish picker', () => {
  assert.equal(validateApplianceCatalog(APPLIANCE_CATALOG), true);
  assert.equal(validateApplianceCatalog(APPLIANCE_CATALOG.slice(0, 5)), false);
  const cooktops = APPLIANCE_CATALOG.filter((m) => m.category === 'cooktop');
  for (const hob of cooktops) {
    assert.equal(hob.supportsIgnition, true);
    assert.ok(hob.ignitionKind === 'gas' || hob.ignitionKind === 'radiant');
  }
  const laundry = APPLIANCE_CATALOG.filter((m) => m.category === 'laundry');
  for (const unit of laundry) {
    assert.equal(unit.supportsFinishPicker, true);
    assert.ok(
      unit.defaultFinish === 'white' ||
        unit.defaultFinish === 'silver' ||
        unit.defaultFinish === 'black',
    );
  }
});

test('every model has finite camera coordinates looking near center', () => {
  for (const item of APPLIANCE_CATALOG) {
    assert.equal(item.initialCameraPos.length, 3);
    assert.equal(item.cameraTarget.length, 3);
    for (const v of [...item.initialCameraPos, ...item.cameraTarget]) {
      assert.ok(Number.isFinite(v));
    }
  }
});
