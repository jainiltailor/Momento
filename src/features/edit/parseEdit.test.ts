import { describe, expect, it } from 'vitest';
import { parseEdit } from './parseEdit.ts';

describe('parseEdit', () => {
  it('changes title and subtitle, keeping the user casing', () => {
    expect(parseEdit('Change the title to "Goa 2026"').ops).toEqual([
      { type: 'title', value: 'Goa 2026' },
    ]);
    expect(parseEdit('subtitle: July with the gang').ops).toEqual([
      { type: 'subtitle', value: 'July with the gang' },
    ]);
    expect(parseEdit('change the title to Priya and Arjun').ops).toEqual([
      { type: 'title', value: 'Priya and Arjun' },
    ]);
    expect(
      parseEdit('on page 1 change the title to Highlands 2024 and handwritten font').ops,
    ).toEqual([
      { type: 'title', value: 'Highlands 2024', page: 1 },
      { type: 'font', font: 'script', page: 1 },
    ]);
  });

  it('reads several requests in one sentence', () => {
    expect(parseEdit('bigger handwritten text at the top, and make it warmer').ops).toEqual([
      { type: 'textSize', factor: 1.2 },
      { type: 'font', font: 'script' },
      { type: 'textPosition', position: 'top' },
      { type: 'warmth', delta: 0.09 },
    ]);
  });

  it('handles looks, amounts and colours', () => {
    expect(parseEdit('black and white').ops).toEqual([{ type: 'mood', mood: 'mono' }]);
    expect(parseEdit('a little brighter').ops).toEqual([{ type: 'brightness', delta: 0.05 }]);
    expect(parseEdit('cream background').ops).toEqual([{ type: 'background', color: '#f6efe2' }]);
    expect(parseEdit('make the text gold').ops).toEqual([{ type: 'textColor', color: '#c9a14a' }]);
    expect(parseEdit('remove the text').ops).toEqual([{ type: 'removeText' }]);
  });

  it('handles photo requests and page targets', () => {
    expect(parseEdit('use photo 3 first').ops).toEqual([{ type: 'photoFirst', index: 3 }]);
    expect(parseEdit('replace the second photo').ops).toEqual([{ type: 'replacePhoto', index: 2 }]);
    expect(parseEdit('remove the last photo').ops).toEqual([{ type: 'removePhoto', index: -1 }]);
    expect(parseEdit('replace photo 2').ops).toEqual([{ type: 'replacePhoto', index: 2 }]);
    expect(parseEdit('on page 2 change the title to Day two').ops).toEqual([
      { type: 'title', value: 'Day two', page: 2 },
    ]);
  });

  it('reads pace changes for videos', () => {
    expect(parseEdit('faster cuts').ops).toEqual([{ type: 'pace', factor: 1.35 }]);
    expect(parseEdit('a bit slower please').ops).toEqual([{ type: 'pace', factor: 0.75 }]);
  });

  it('reports what it could not understand', () => {
    const r = parseEdit('make it more magical, and bigger text');
    expect(r.unknown).toEqual(['make it more magical']);
    expect(r.ops).toEqual([{ type: 'textSize', factor: 1.2 }]);
  });
});

describe('more requests', () => {
  const ops = (t: string) => parseEdit(t).ops;
  it('understands swaps, shapes, pages, text boxes and zoom', () => {
    expect(ops('swap photo 2 and 4')).toEqual([{ type: 'swapPhotos', a: 2, b: 4 }]);
    expect(ops('switch photos 1 with 3')).toEqual([{ type: 'swapPhotos', a: 1, b: 3 }]);
    expect(ops('make the photos round')).toEqual([{ type: 'shape', shape: 'circle' }]);
    expect(ops('rounded corners on page 2')).toEqual([
      { type: 'shape', shape: 'rounded', page: 2 },
    ]);
    expect(ops('delete page 4')).toEqual([{ type: 'removePage', page: 4 }]);
    expect(ops('move slide 3 to the start')).toEqual([{ type: 'movePage', to: 'start', page: 3 }]);
    expect(ops('add text "Sun and sand"')).toEqual([{ type: 'addText', text: 'Sun and sand' }]);
    expect(ops('zoom in on photo 1')).toEqual([{ type: 'zoomPhoto', index: 1, factor: 1.3 }]);
  });
});

describe('page art edits', () => {
  it('turns page art off and on', () => {
    expect(parseEdit('plain background').ops).toContainEqual({ type: 'art', on: false });
    expect(parseEdit('no patterns or doodles').ops).toContainEqual({ type: 'art', on: false });
    expect(parseEdit('add patterns back').ops).toContainEqual({ type: 'art', on: true });
  });
});
