import assert from 'node:assert/strict';
import test from 'node:test';
import { getMuscleActivation } from '../src/utils/muscleActivation.js';

test('biceps curl primary muscle is biceps', () => {
  assert.deepEqual(getMuscleActivation({ id:'Bicep Curl', supported:true, highlightMuscles:['biceps'] }), { primary:['biceps'], secondary:[] });
});
test('assisting muscles are not mislabeled primary', () => {
  assert.deepEqual(getMuscleActivation({ id:'Push-up', supported:true, highlightMuscles:['chest','triceps','shoulders'] }), { primary:['chest'], secondary:['triceps','shoulders'] });
});
test('squat has explicit multi-primary muscles', () => {
  assert.deepEqual(getMuscleActivation({ id:'Squat', supported:true, highlightMuscles:['quads','glutes','hamstrings'] }), { primary:['quads','glutes'], secondary:['hamstrings'] });
});
test('unknown exercise does not invent activation', () => {
  assert.deepEqual(getMuscleActivation({supported:false, highlightMuscles:['chest']}), {primary:[],secondary:[]});
});
