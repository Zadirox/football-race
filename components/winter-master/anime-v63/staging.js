export const grips = {
    malder: [[78, 273], [474, 448]], klyk: [[73, 289], [495, 445]], fazzy: [[72, 277], [456, 429]], proxy: [[70, 278], [491, 439]], serge: [[85, 316], [462, 449]]
};
// Staging uses pivot coordinates measured from the approved art, not a rescaled generic A-pose.
export const resting = {
    malder: [],
    klyk: [{ side: 'L', wrist: grips.klyk[0], target: [175, 347], bend: 1 }],
    fazzy: [{ side: 'L', wrist: grips.fazzy[0], target: [235, 199], bend: 1 }, { side: 'R', wrist: grips.fazzy[1], target: [256, 378], bend: -1 }],
    proxy: [{ side: 'L', wrist: grips.proxy[0], target: [163, 466], bend: 1 }, { side: 'R', wrist: grips.proxy[1], target: [384, 460], bend: -1 }],
    serge: [{ side: 'L', wrist: grips.serge[0], target: [155, 433], bend: 1 }, { side: 'R', wrist: grips.serge[1], target: [401, 474], bend: -1 }]
};
export const faceMarks = {
    // normalized within the original cropped head bitmap: mouth, outer brow, lens
    malder: [.305, .48, .41, .30, .0, .0], klyk: [.35, .61, .44, .43, 0, 0], fazzy: [.39, .47, .47, .26, .45, .32],
    proxy: [.46, .75, .49, .48, 0, 0], serge: [.43, .67, .53, .46, 0, 0]
};
