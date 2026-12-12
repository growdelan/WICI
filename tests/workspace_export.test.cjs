'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {csv} = require('../src/wici/static/js/workspace-export.js');

test('CSV preserves Polish text, zeros and embedded delimiters and quotes',()=>{
  const text = csv([['Łódź; "Centrum"',0,'wiatr\nopad',null]]);
  assert.ok(text.startsWith('\ufeff"Nazwa";'));
  assert.ok(text.endsWith('"Łódź; ""Centrum""";"0";"wiatr\nopad";""\r\n'));
});
test('CSV treats formula-like values as literal text even after whitespace',()=>{
  for (const value of ['=1+1',' \n+123','\t@x','-test']) {
    assert.ok(csv([[value]]).endsWith('"\''+value+'"\r\n'));
  }
});
