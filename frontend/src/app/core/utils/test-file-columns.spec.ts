import {
  missingTestColumns,
  testFileMissingColumnsNote,
  testFileTargetProblem,
} from './test-file-columns';

describe('test-file-columns', () => {
  it('lists training columns the test file lacks, in training order', () => {
    expect(missingTestColumns(['id', 'a', 'b', 'y'], ['b', 'id'])).toEqual(['a', 'y']);
    expect(missingTestColumns(['a'], ['a', 'extra'])).toEqual([]);
  });

  it('blocks only when the chosen target is missing', () => {
    expect(testFileTargetProblem(null, ['y'])).toBeNull();
    expect(testFileTargetProblem('y', ['a'])).toBeNull();
    expect(testFileTargetProblem('y', ['y'])).toContain('no tiene la columna objetivo «y»');
  });

  it('names the other missing columns, at most five', () => {
    expect(testFileMissingColumnsNote('y', ['y'])).toBeNull();
    const note = testFileMissingColumnsNote('y', ['y', 'a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(note).toContain('«a», «b», «c», «d», «e» y 2 más');
    expect(note).not.toContain('«y»');
  });
});
