/* Shared MakeHuman morph renderer. Source mesh is CC0; see NUTRITION-MANNEQUIN-ATTRIBUTION.md. */
(function attachNutritionMannequin(root) {
  'use strict';

  const N = 13380;
  const ZONES = [
    ['Ventre', 34, 22], ['Poignées d’amour', 26, 15], ['Hanches', 9, 26],
    ['Fesses', 13, 27], ['Cuisses', 8, 18], ['Bras', 9, 13],
    ['Pectoraux / poitrine', 18, 12], ['Dos', 10, 10], ['Menton', 10, 7]
  ];
  const GRAS = [
    [[0, -.75], [2, -.45], [4.6, 0], [9, .65], [14, 1.05], [25, 1.5], [45, 1.75]],
    [[1, -.85], [4, -.45], [6.5, 0], [12, .65], [18, 1.05], [30, 1.45], [45, 1.6]]
  ];
  const MUSC = [
    [[15, -1], [19, 0], [22, .8], [25, 1.35], [30, 2]],
    [[12, -1], [15, 0], [18, .8], [21, 1], [25, 1.2]]
  ];
  const DEF = [
    [[4, 1.5], [7, 1.15], [11, .75], [15, .35], [20, .04], [23, 0]],
    [[10, 1.25], [13, .95], [17, .55], [22, .18], [27, 0]]
  ];
  const bound = value => Math.max(0, Math.min(1, value));
  const smooth = value => {
    const t = bound(value);
    return t * t * (3 - 2 * t);
  };
  const parts = value => value < 0 ? [-value, 1 + value, 0] : [0, 1 - value, value];
  const ellipseAlong = (x, y, cx, cy, longRadius, shortRadius, angle) => {
    const dx = x - cx, dy = y - cy;
    const along = dx * Math.cos(angle) + dy * Math.sin(angle);
    const across = -dx * Math.sin(angle) + dy * Math.cos(angle);
    return Math.exp(-((along / longRadius) ** 2 + (across / shortRadius) ** 2));
  };
  const curve = (value, points) => {
    let index = 1;
    while (index < points.length - 1 && value > points[index][0]) index++;
    const [x1, y1] = points[index - 1];
    const [x2, y2] = points[index];
    return y1 + (y2 - y1) * bound((value - x1) / (x2 - x1));
  };
  const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0)).buffer;

  let shared;

  function buildSharedModel() {
    const data = root.NUTRITION_MAKEHUMAN_DATA;
    if (!data || data.vertexCount !== N) throw new Error('Le modèle 3D MakeHuman est indisponible.');
    const source = new Int16Array(decode(data.positions));
    const quads = new Uint16Array(decode(data.quads));
    if (source.length !== N * 3 * 18 || quads.length % 4) throw new Error('Les données du mannequin 3D sont incomplètes.');

    const parents = Array.from({ length: N }, (_, index) => [index]);
    const edgeMap = new Map();
    const triangles = [];
    const wire = [];
    const midpoint = (a, b) => {
      const key = a < b ? a * N + b : b * N + a;
      let result = edgeMap.get(key);
      if (result === undefined) {
        result = parents.push([a, b]) - 1;
        edgeMap.set(key, result);
        wire.push(a, result, result, b);
      }
      return result;
    };
    for (let i = 0; i < quads.length; i += 4) {
      const face = Array.from(quads.subarray(i, i + 4));
      const edges = face.map((vertex, index) => midpoint(vertex, face[(index + 1) % 4]));
      const center = parents.push(face) - 1;
      for (let index = 0; index < 4; index++) {
        const vertex = face[index];
        const next = edges[index];
        const previous = edges[(index + 3) % 4];
        triangles.push(vertex, next, center, vertex, center, previous);
      }
    }

    const vertexCount = parents.length;
    const interpolate = (input, output) => {
      for (let vertex = 0; vertex < vertexCount; vertex++) {
        let x = 0, y = 0, z = 0;
        const members = parents[vertex];
        for (let index = 0; index < members.length; index++) {
          const offset = members[index] * 3;
          x += input[offset];
          y += input[offset + 1];
          z += input[offset + 2];
        }
        output[vertex * 3] = x / members.length;
        output[vertex * 3 + 1] = y / members.length;
        output[vertex * 3 + 2] = z / members.length;
      }
    };
    const normals = positions => {
      const output = new Float32Array(vertexCount * 3);
      for (let i = 0; i < triangles.length; i += 3) {
        const a = triangles[i] * 3, b = triangles[i + 1] * 3, c = triangles[i + 2] * 3;
        const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
        const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (const offset of [a, b, c]) {
          output[offset] += x;
          output[offset + 1] += y;
          output[offset + 2] += z;
        }
      }
      for (let i = 0; i < output.length; i += 3) {
        const length = Math.hypot(output[i], output[i + 1], output[i + 2]) || 1;
        output[i] /= length;
        output[i + 1] /= length;
        output[i + 2] /= length;
      }
      return output;
    };
    const cards = [4, 13].map(shapeIndex => {
      const input = new Float32Array(N * 3);
      let maxY = 0;
      for (let i = 0; i < input.length; i++) {
        input[i] = source[shapeIndex * N * 3 + i] / 10000;
        if (i % 3 === 1 && input[i] > maxY) maxY = input[i];
      }
      const refined = new Float32Array(vertexCount * 3);
      interpolate(input, refined);
      const normal = normals(refined);
      for (let i = 0; i < refined.length; i++) refined[i] *= 1.748 / maxY;
      const volume = new Float32Array(vertexCount);
      const definition = new Float32Array(vertexCount);
      const striations = new Float32Array(vertexCount);
      const skin = new Float32Array(vertexCount);
      const breast = new Float32Array(vertexCount);
      const roll = new Float32Array(vertexCount);
      const zones = ZONES.map(() => new Float32Array(vertexCount));
      for (let vertex = 0; vertex < vertexCount; vertex++) {
        const x = Math.abs(refined[vertex * 3]), y = refined[vertex * 3 + 1], nz = normal[vertex * 3 + 2];
        const front = bound((nz - .1) / .4), back = bound((-nz - .1) / .4);
        const torso = bound((.19 - x) / .03) * (y > .86 ? 1 : 0);
        const fatTorso = smooth((.31 - x) / .16) * smooth((y - .66) / .18) * smooth((1.55 - y) / .2);
        const leg = y < .88 && x < .25 ? 1 : 0;
        const legVolume = smooth((1.04 - y) / .18) * smooth((.34 - x) / .18);
        const d = (cx, cy, rx, ry, power = 2) =>
          Math.exp(-(Math.abs((x - cx) / rx) ** power + Math.abs((y - cy) / ry) ** power));
        const between = (low, high) => bound((y - low) / .02) * bound((high - y) / .02);
        let abdominals = 0;
        for (const yy of [1.198, 1.145, 1.092]) abdominals += d(.035, yy, .028, .024, 4);
        abdominals += .7 * d(.03, 1.025, .028, .035, 4);
        let muscles = 0;
        let definitionLines = front * torso * (
          3.5 * d(0, 1.12, .007, .13, 8) +
          3 * (d(.035, 1.171, .035, .006) + d(.035, 1.118, .035, .006)) +
          3 * d(.072, 1.13, .008, .1, 4) +
          6 * Math.exp(-(((y - 1.258 - 3 * (x - .075) ** 2) / .01) ** 2)) * bound((.15 - x) / .03) +
          4 * d(0, 1.32, .008, .055, 4) +
          5 * Math.exp(-(((x - .035 - (y - .93) * .75) / .008) ** 2)) * between(.93, 1.05) +
          3 * Math.max(0, Math.sin((y + x * .7) * 180)) * d(.125, 1.19, .018, .045)
        );
        muscles = front * torso * (
          11 * d(.085, 1.312, .068, .048, 4) + 4 * d(.115, 1.1, .03, .07)
        );
        const bump = (cx, cy, radius) => Math.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (radius * radius)));
        muscles += 11 * bump(.215, 1.385, .048) +
          (8 * front + 9 * back) * bump(.268, 1.30, .042) +
          5 * bump(.365, 1.165, .042);
        definitionLines += 4 * Math.exp(-(((Math.hypot(x - .215, y - 1.39) - .062) / .009) ** 2)) *
          bound((x - .16) / .03) * bound((1.39 - y) / .02);
        muscles += leg * (
          front * (7 * d(.105, .72, .028, .13) + 6 * d(.155, .70, .026, .13) + 8 * d(.078, .56, .022, .045)) +
          back * (9 * d(.14, .40, .04, .07) + 4 * d(.11, .70, .05, .13))
        );
        definitionLines += leg * (
          front * 4 * d(.13 - (.75 - y) * .1, .70, .008, .11, 4) +
          back * 4 * d(.14, .40, .006, .06, 4)
        );
        muscles += back * (
          torso * (5 * d(.04, 1.39, .04, .06) + 7 * d(.11, 1.24, .05, .09) + 4 * d(.035, 1.1, .022, .09)) +
          6 * d(.075, .91, .055, .06)
        );
        definitionLines += back * torso * (5 * d(0, 1.22, .01, .19, 8) + 3 * d(.085, 1.29, .04, .008));
        definitionLines -= front * torso * 6 * abdominals;
        striations[vertex] = Math.max(0, Math.sin((y * .8 + x * (y > 1.2 ? -1.6 : .9)) * 420)) *
          (d(.09, 1.31, .06, .08) * front + bump(.22, 1.38, .05) + d(.12, .70, .05, .12) * leg) / 600;
        volume[vertex] = muscles / 1000;
        definition[vertex] = definitionLines / 1000;
        skin[vertex] = bound((1.47 - y) / .05) * bound((y - .08) / .06) * bound((.52 - x) / .14);
        breast[vertex] = front * d(.095, 1.29, .08, .085);
        const weights = [
          front * torso * d(0, 1.06, .11, .11),
          (1 - .6 * front) * d(.125, 1.075, .05, .055) * bound((.22 - x) / .03),
          d(.16, .93, .055, .075) * bound((.25 - x) / .03),
          back * d(.08, .91, .075, .07),
          d(.11, .73, .1, .15, 4) * leg,
          bump(.27, 1.30, .075) * bound((x - .19) / .03),
          front * torso * d(.095, 1.285, .06, .05),
          back * torso * d(.09, 1.2, .08, .07),
          front * d(0, 1.50, .055, .03)
        ];
        weights.forEach((weight, index) => { zones[index][vertex] = weight; });
        const line = (center, width) => Math.exp(-(((y - center) / width) ** 2));
        const torsoMask = bound((.23 - x) / .04);
        const apronFront = bound((nz + .2) / .5);
        const apronBack = bound((.1 - nz) / .5);
        roll[vertex] = (torsoMask * (
          apronFront * (34 * line(1.025, .045) * bound((.19 - x) / .08) -
            20 * line(.958 + 1.2 * x * x, .014) + 12 * line(1.13, .03) -
            9 * line(1.175 + .5 * x * x, .012) - 10 * line(1.252 + 2 * (x - .08) ** 2, .012)) +
          apronBack * (10 * line(1.10 - .3 * x, .025) - 9 * line(1.14 - .3 * x, .011) +
            9 * line(1.19 - .2 * x, .025) - 8 * line(1.235 - .2 * x, .011) - 6 * line(1.055, .012))
        ) + apronFront * bound((.07 - x) / .03) *
          (9 * line(1.485, .015) - 6 * line(1.462, .007))) / 1000;
      }
      return { volume, definition, striations, skin, breast, roll, zones };
    });

    return {
      source, quads, triangles: new Uint32Array(triangles), wire: new Uint32Array(wire),
      vertexCount, interpolate, normals, cards
    };
  }

  function formModel(state, zoneMix, output, factors, colors) {
    const model = shared;
    const base = new Float32Array(N * 3);
    const { fat, sex } = state;
    const { fatMorph, muscleMorph, obesity, adiposity, definitionFactor, striationFactor } = factors;
    const shapeMuscle = muscleMorph;
    const muscleBlend = parts(shapeMuscle);
    for (let sexIndex = 0; sexIndex < 2; sexIndex++) {
      const sexWeight = sexIndex === 0 ? 1 - sex : sex;
      if (!sexWeight) continue;
      const fatBlend = parts(fatMorph);
      for (let m = 0; m < 3; m++) {
        for (let f = 0; f < 3; f++) {
          const weight = sexWeight * muscleBlend[m] * fatBlend[f] / 10000;
          if (!weight) continue;
          const offset = (sexIndex * 9 + m * 3 + f) * N * 3;
          for (let index = 0; index < base.length; index++) base[index] += model.source[offset + index] * weight;
        }
      }
    }
    if (sex > 0 && root.NUTRITION_MAKEHUMAN_BREAST_DATA) {
      const height = factors.heightM;
      const breastMass = curve(state.cup, [[0, .25], [1, .4], [2, .6], [3, .9], [4, 1.25], [5, 1.7]]);
      const frame = Math.max(.85, Math.min(1.2, Math.sqrt(factors.weightKg * fat / 100 / (17 * (height / 1.65) ** 2))));
      const adjustment = (state.cup - 2) * (state.cup > 2 ? .32 : .45) + (frame - 1) * .8;
      if (adjustment > 0) {
        const delta = root.NUTRITION_MAKEHUMAN_BREAST_DATA;
        const scale = Math.min(1.15, adjustment) * sex / 10000;
        for (let i = 0; i < base.length; i++) base[i] += delta[i] * scale;
      }
      factors.breastMassKg = breastMass;
    }
    model.interpolate(base, output);
    const normal = model.normals(output);
    const skin = new Float32Array(model.vertexCount);
    for (let i = 0; i < skin.length; i++) {
      skin[i] = model.cards[0].skin[i] * (1 - sex) + model.cards[1].skin[i] * sex;
    }
    const normalMask = new Float32Array(model.vertexCount).fill(1);
    diffuseSurface(normal, model.triangles, normalMask, 1, 8);
    for (let i = 0; i < normal.length; i += 3) {
      const length = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
      normal[i] /= length;
      normal[i + 1] /= length;
      normal[i + 2] /= length;
    }
    const fatSpread = Math.max(0, factors.adjustedFat - (11 + 9 * sex)) / 30;
    const volumeScale = (1 - .45 * sex) * muscleMorph * 1.5 * (1 - obesity);
    const definitionScale = (1 - .4 * sex) * definitionFactor * (1.15 + .25 * Math.max(0, muscleMorph));
    for (let vertex = 0; vertex < model.vertexCount; vertex++) {
      let offset = 0;
      for (let sexIndex = 0; sexIndex < 2; sexIndex++) {
        const sexWeight = sexIndex === 0 ? 1 - sex : sex;
        if (!sexWeight) continue;
        const card = model.cards[sexIndex];
        let displacement = card.volume[vertex] * volumeScale -
          card.definition[vertex] * definitionScale - card.striations[vertex] * striationFactor +
          card.roll[vertex] * obesity * .65 * zoneMix[0];
        for (let index = 0; index < ZONES.length; index++) {
          displacement += card.zones[index][vertex] * ZONES[index][sexIndex + 1] / 1000 *
            (fatSpread * (1 + .1 * obesity) + (zoneMix[index] - 1) * (1 + fatSpread) * (zoneMix[index] > 1 ? 1 : .45));
        }
        offset += sexWeight * displacement;
        output[vertex * 3 + 1] -= sexWeight * obesity * (
          .014 * card.zones[0][vertex] * zoneMix[0] + .025 * card.zones[6][vertex] * zoneMix[6]
        );
      }
      const shade = 1 - Math.min(.32, Math.max(0, model.cards[sex].definition[vertex]) * definitionScale * 75);
      colors[vertex * 3] = .42 * shade;
      colors[vertex * 3 + 1] = .44 * shade;
      colors[vertex * 3 + 2] = .455 * shade;
      output[vertex * 3] += normal[vertex * 3] * offset;
      output[vertex * 3 + 1] += normal[vertex * 3 + 1] * offset;
      output[vertex * 3 + 2] += normal[vertex * 3 + 2] * offset;
    }
    calibrateBodyVolume(output, model, state, factors);
  }

  function bodyFactors(state) {
    const female = state.sex === 1;
    const heightM = Number(state.heightCm) > 0 ? Number(state.heightCm) / 100 : 1.748;
    const weightKg = Number(state.weightKg) >= 25 ? Number(state.weightKg) : 75;
    const limits = nutritionMannequinCompositionLimits({
      sex: female ? 'female' : 'male', heightCm: heightM * 100,
      weightKg, bodyFatPercent: state.fat
    });
    const fat = Math.max(limits.minBodyFatPercent, Math.min(limits.maxBodyFatPercent, state.fat));
    const breastMassKg = curve(state.cup, [[0, .25], [1, .4], [2, .6], [3, .9], [4, 1.25], [5, 1.7]]);
    const adjustedFat = Math.max(3, fat - 100 * state.sex * (breastMassKg - .6) / weightKg);
    const fatMassIndex = weightKg * adjustedFat / 100 / (heightM * heightM);
    const ffmi = weightKg * (1 - adjustedFat / 100) / (heightM * heightM);
    const correctedFFMI = ffmi - .4 * Math.max(0, fatMassIndex - 6);
    const sexIndex = female ? 1 : 0;
    const musclePoints = MUSC[sexIndex], definitionPoints = DEF[sexIndex];
    const muscleMorph = curve(
      Math.max(musclePoints[0][0], Math.min(musclePoints[musclePoints.length - 1][0], correctedFFMI)),
      musclePoints
    );
    const adiposity = bound((adjustedFat - (female ? 18 : 11)) / (female ? 36 : 30));
    const definitionFactor = curve(
      Math.max(definitionPoints[0][0], Math.min(definitionPoints[definitionPoints.length - 1][0], adjustedFat)),
      definitionPoints
    );
    const striationFactor = Math.max(0, definitionFactor - 1) * 2;
    const fatMorph = curve(fatMassIndex, GRAS[sexIndex]);
    const obesity = bound((adjustedFat - (female ? 37 : 28)) / 20);
    return {
      heightM, weightKg, fatMassIndex, ffmi, correctedFFMI, adiposity, obesity,
      muscleMorph, definitionFactor, striationFactor, fatMorph, adjustedFat, breastMassKg,
      minBodyFatPercent: limits.minBodyFatPercent, maxBodyFatPercent: limits.maxBodyFatPercent,
      minWeightKg: limits.minWeightKg, maxWeightKg: limits.maxWeightKg,
      fatMassKg: weightKg * fat / 100, leanMassKg: weightKg * (1 - fat / 100),
      waterKg: weightKg * (1 - fat / 100) * .73,
      boneMineralKg: weightKg * (1 - fat / 100) * .06,
      skeletalMuscleEstimateKg: weightKg * (1 - fat / 100) * (female ? .46 : .52)
    };
  }

  function nutritionMannequinCompositionLimits(profile = {}) {
    const female = profile.sex === 'female' || profile.sex === 1;
    const heightM = Number(profile.heightCm) > 0 ? Number(profile.heightCm) / 100 : 1.748;
    const weightKg = Number(profile.weightKg) >= 25 ? Number(profile.weightKg) : 75;
    const correction = 6.1 * (1.8 - heightM);
    const ffmiBounds = fat => {
      const min = (female ? 12.8 + Math.max(0, fat - 30) * .17 : 15.5 + Math.max(0, fat - 20) * .15) - correction;
      const max = (female ? 21.5 + Math.max(0, fat - 35) * .12 : 25 + Math.max(0, fat - 25) * .1) - correction;
      const leanFactor = 1 - fat / 100;
      return {
        minWeightKg: min * heightM * heightM / leanFactor,
        maxWeightKg: max * heightM * heightM / leanFactor
      };
    };
    let minBodyFatPercent = 4, maxBodyFatPercent = 55;
    if (weightKg > ffmiBounds(minBodyFatPercent).maxWeightKg) {
      if (weightKg > ffmiBounds(55).maxWeightKg) minBodyFatPercent = 55;
      else {
        let low = 4, high = 55;
        for (let i = 0; i < 28; i++) {
          const mid = (low + high) / 2;
          if (weightKg <= ffmiBounds(mid).maxWeightKg) high = mid;
          else low = mid;
        }
        minBodyFatPercent = high;
      }
    }
    if (weightKg < ffmiBounds(maxBodyFatPercent).minWeightKg) {
      if (weightKg < ffmiBounds(4).minWeightKg) maxBodyFatPercent = 4;
      else {
        let low = 4, high = 55;
        for (let i = 0; i < 28; i++) {
          const mid = (low + high) / 2;
          if (weightKg >= ffmiBounds(mid).minWeightKg) low = mid;
          else high = mid;
        }
        maxBodyFatPercent = low;
      }
    }
    const feasible = minBodyFatPercent <= maxBodyFatPercent;
    if (!feasible) {
      const fallback = Math.min(55, Math.max(4, Number(profile.bodyFatPercent) || 24));
      minBodyFatPercent = fallback;
      maxBodyFatPercent = fallback;
    }
    const range = ffmiBounds(profile.bodyFatPercent == null
      ? Math.min(55, Math.max(4, (minBodyFatPercent + maxBodyFatPercent) / 2))
      : Math.min(maxBodyFatPercent, Math.max(minBodyFatPercent, Number(profile.bodyFatPercent))));
    return { minBodyFatPercent, maxBodyFatPercent, feasible, ...range, heightM, weightKg, correction };
  }

  root.nutritionMannequinCompositionLimits = nutritionMannequinCompositionLimits;

  function volumeAndArea(positions, triangles) {
    let signedVolume = 0, area = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i] * 3, b = triangles[i + 1] * 3, c = triangles[i + 2] * 3;
      const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
      const bx = positions[b], by = positions[b + 1], bz = positions[b + 2];
      const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
      signedVolume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      const ux = by - ay, uy = bz - az, uz = bx - ax;
      const vx = cy - ay, vy = cz - az, vz = cx - ax;
      area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    }
    return { volume: Math.abs(signedVolume) / 6, area: area / 2 };
  }

  function diffuseSurface(positions, triangles, skin, amount, iterations = 2) {
    const sums = new Float32Array(positions.length);
    const counts = new Uint16Array(skin.length);
    for (let iteration = 0; iteration < iterations; iteration++) {
      sums.fill(0);
      counts.fill(0);
      for (let i = 0; i < triangles.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const vertex = triangles[i + j], a = triangles[i + (j + 1) % 3], b = triangles[i + (j + 2) % 3];
          const offset = vertex * 3, aOffset = a * 3, bOffset = b * 3;
          sums[offset] += positions[aOffset] + positions[bOffset];
          sums[offset + 1] += positions[aOffset + 1] + positions[bOffset + 1];
          sums[offset + 2] += positions[aOffset + 2] + positions[bOffset + 2];
          counts[vertex] += 2;
        }
      }
      for (let vertex = 0; vertex < skin.length; vertex++) {
        if (!counts[vertex] || !skin[vertex]) continue;
        const offset = vertex * 3, weight = amount * skin[vertex];
        for (let axis = 0; axis < 3; axis++) {
          positions[offset + axis] += (sums[offset + axis] / counts[vertex] - positions[offset + axis]) * weight;
        }
      }
    }
  }

  function calibrateBodyVolume(positions, model, state, factors) {
    const heightScale = Math.max(.75, Math.min(1.2, factors.heightM / 1.748));
    const targetVolume = factors.weightKg * (factors.adjustedFat + 450) / 495 / 1000;
    const skin = new Float32Array(model.vertexCount);
    for (let i = 0; i < skin.length; i++) {
      skin[i] = model.cards[0].skin[i] * (1 - state.sex) + model.cards[1].skin[i] * state.sex;
    }
    const soft = bound((factors.adjustedFat - (16 + 9 * state.sex)) / 22);
    if (soft > 0) {
      diffuseSurface(positions, model.triangles, skin, .5 * soft, 7);
    }
    let geometry = volumeAndArea(positions, model.triangles);
    if (!(geometry.volume > 0) || !(geometry.area > 0)) return;
    const actualVolume = geometry.volume * heightScale ** 3;
    const widthScale = Math.max(.9, Math.min(1.12, Math.sqrt(targetVolume / actualVolume)));
    if (Math.abs(widthScale - 1) > .001) {
      for (let i = 0; i < model.vertexCount; i++) {
        const offset = i * 3;
        const lowerBody = smooth((1.486 - positions[offset + 1]) / .087);
        const scale = 1 + (widthScale - 1) * lowerBody;
        positions[offset] *= scale;
        positions[offset + 2] *= scale;
      }
      geometry = volumeAndArea(positions, model.triangles);
    }
    const adjustedVolume = geometry.volume * heightScale ** 3;
    const adjustedArea = geometry.area * heightScale ** 2;
    if (!(adjustedArea > 0)) return;
    const delta = Math.max(-.012, Math.min(.03, (targetVolume - adjustedVolume) / (adjustedArea * .8))) / heightScale;
    if (Math.abs(delta) < .0001) return;
    const normals = model.normals(positions);
    for (let i = 0; i < model.vertexCount; i++) {
      const offset = i * 3, amount = delta * skin[i];
      positions[offset] += normals[offset] * amount;
      positions[offset + 1] += normals[offset + 1] * amount;
      positions[offset + 2] += normals[offset + 2] * amount;
    }
  }

  function cleanState(state = {}) {
    return {
      fat: Math.max(4, Math.min(55, Number(state.fat) || 18)),
      sex: state.sex === 'female' || state.sex === 1 ? 1 : 0,
      weightKg: Number(state.weightKg) || 0,
      heightCm: Number(state.heightCm) || 174.8,
      cup: Math.max(0, Math.min(5, Number.isFinite(Number(state.cup)) ? Number(state.cup) : 2))
    };
  }

  function createComparison(container, initial = {}) {
    if (!root.THREE) throw new Error('Three.js n’est pas chargé.');
    if (!container) throw new Error('La zone du mannequin 3D est introuvable.');
    shared ||= buildSharedModel();
    const THREE = root.THREE;
    const zoneMix = Array(ZONES.length).fill(1);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', 'Deux mannequins 3D : composition actuelle et scénario visé');
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, .1, 20);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, .62));
    const keyLight = new THREE.DirectionalLight(0xffffff, .55);
    keyLight.position.set(2, 2.6, 2.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -.0004;
    keyLight.shadow.normalBias = .012;
    Object.assign(keyLight.shadow.camera, { left: -1.7, right: 1.7, top: 2, bottom: -1.2 });
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xdde6ff, .25);
    fillLight.position.set(-3, 1.5, -1);
    scene.add(fillLight);
    const comparison = new THREE.Group();
    scene.add(comparison);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: .6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
    });
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x4d5356, transparent: true, opacity: .22 });
    const models = [-.43, .43].map(x => {
      const positions = new Float32Array(shared.vertexCount * 3);
      const attribute = new THREE.BufferAttribute(positions, 3);
      const colors = new Float32Array(shared.vertexCount * 3);
      attribute.setUsage(THREE.DynamicDrawUsage);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', attribute);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(new THREE.BufferAttribute(shared.triangles, 1));
      const wireGeometry = new THREE.BufferGeometry();
      wireGeometry.setAttribute('position', attribute);
      wireGeometry.setIndex(new THREE.BufferAttribute(shared.wire, 1));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const lines = new THREE.LineSegments(wireGeometry, lineMaterial);
      lines.visible = false;
      lines.frustumCulled = false;
      const group = new THREE.Group();
      group.position.x = x;
      group.add(mesh, lines);
      comparison.add(group);
      return { positions, colors, attribute, geometry, wireGeometry, group, lines };
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: .18 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    let targets = [cleanState(initial.before), cleanState(initial.after)];
    let comparisonMode = initial.comparisonMode !== false;
    let heightScale = Math.max(.75, Math.min(1.2, (Number(initial.heightCm) || 174.8) / 174.8));
    const setComparisonMode = visible => {
      comparisonMode = Boolean(visible);
      models[0].group.position.x = comparisonMode ? -.43 : 0;
      models[1].group.visible = comparisonMode;
      models[1].group.position.x = .43;
      const description = comparisonMode
        ? 'Deux mannequins 3D : composition actuelle et scénario visé'
        : 'Mannequin 3D actuel';
      renderer.domElement.setAttribute('aria-label', description);
      container.setAttribute('aria-label', description);
    };
    setComparisonMode(comparisonMode);
    models.forEach(model => model.group.scale.setScalar(heightScale));
    let current = targets.map(state => ({ ...state }));
    let angle = 0, pointerX = null, lastFrame = 0, animationId = 0, destroyed = false, gridVisible = false;
    const updateModel = index => {
      const state = current[index];
      const factors = bodyFactors(state);
      formModel(state, zoneMix, models[index].positions, factors, models[index].colors);
      models[index].attribute.needsUpdate = true;
      models[index].geometry.attributes.color.needsUpdate = true;
      models[index].geometry.computeVertexNormals();
    };
    const onResize = () => {
      if (destroyed) return;
      const width = container.clientWidth, height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.set(0, 1, Math.max(.98, .68 / camera.aspect) / Math.tan(14 * Math.PI / 180));
      camera.lookAt(0, .86, 0);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(container);
    const pointerDown = event => {
      pointerX = event.clientX;
      try { container.setPointerCapture(event.pointerId); } catch (_) {}
    };
    const pointerMove = event => {
      if (pointerX == null) return;
      angle += (event.clientX - pointerX) * .01;
      pointerX = event.clientX;
    };
    const pointerEnd = () => { pointerX = null; };
    container.addEventListener('pointerdown', pointerDown);
    container.addEventListener('pointermove', pointerMove);
    container.addEventListener('pointerup', pointerEnd);
    container.addEventListener('pointercancel', pointerEnd);

    const render = timestamp => {
      if (destroyed) return;
      const alpha = 1 - Math.exp(-Math.min((timestamp - lastFrame) / 1000, .1) * 10);
      lastFrame = timestamp;
      for (let index = 0; index < current.length; index++) {
        let changed = false;
        for (const key of ['fat', 'sex', 'cup', 'weightKg', 'heightCm']) {
          const target = targets[index][key];
          if (Math.abs(target - current[index][key]) > .004) {
            current[index][key] += (target - current[index][key]) * alpha;
            changed = true;
          } else {
            current[index][key] = target;
          }
        }
        if (changed) updateModel(index);
      }
      comparison.rotation.y = angle;
      renderer.render(scene, camera);
      animationId = root.requestAnimationFrame(render);
    };
    onResize();
    updateModel(0);
    updateModel(1);
    animationId = root.requestAnimationFrame(render);

    return {
      setStates(before, after) {
        targets = [cleanState(before), cleanState(after)];
      },
      setHeight(heightCm) {
        heightScale = Math.max(.75, Math.min(1.2, (Number(heightCm) || 174.8) / 174.8));
        models.forEach(model => model.group.scale.setScalar(heightScale));
      },
      setComparisonMode,
      setGrid(visible) {
        gridVisible = Boolean(visible);
        models.forEach(model => { model.lines.visible = gridVisible; });
      },
      setZone(index, value) {
        if (index < 0 || index >= zoneMix.length) return;
        zoneMix[index] = Math.max(0, Math.min(2, Number(value) || 0));
        models.forEach((_, modelIndex) => updateModel(modelIndex));
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        root.cancelAnimationFrame(animationId);
        observer.disconnect();
        container.removeEventListener('pointerdown', pointerDown);
        container.removeEventListener('pointermove', pointerMove);
        container.removeEventListener('pointerup', pointerEnd);
        container.removeEventListener('pointercancel', pointerEnd);
        models.forEach(model => {
          model.geometry.dispose();
          model.wireGeometry.dispose();
        });
        floor.geometry.dispose();
        floor.material.dispose();
        material.dispose();
        lineMaterial.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }

  const profileRegistry = root.NUTRITION_MANNEQUIN_PROFILES instanceof Map
    ? root.NUTRITION_MANNEQUIN_PROFILES : new Map();
  root.NUTRITION_MANNEQUIN_PROFILES = profileRegistry;
  const profileApi = {
    version: 1,
    register(profile) {
      if (!profile || !/^[a-z0-9-]+$/.test(profile.id || '') ||
          profile.apiVersion !== 1 || typeof profile.createComparison !== 'function') {
        throw new Error('Profil de mannequin invalide : API v1 requise.');
      }
      profileRegistry.set(profile.id, profile);
      if (profile.default || !root.NUTRITION_MANNEQUIN_DEFAULT_PROFILE) root.NUTRITION_MANNEQUIN_DEFAULT_PROFILE = profile.id;
      return profile.id;
    },
    list() {
      return [...profileRegistry.values()].map(({ id, label, sourceHtml, apiVersion }) => ({ id, label, sourceHtml, apiVersion }));
    },
    get(id) { return profileRegistry.get(id) || null; },
    active() {
      return profileRegistry.get(root.NUTRITION_MANNEQUIN_SELECTED_PROFILE || root.NUTRITION_MANNEQUIN_DEFAULT_PROFILE) || null;
    }
  };
  root.NUTRITION_MANNEQUIN_PROFILE_API = profileApi;
  root.registerNutritionMannequinProfile = profileApi.register;
  root.listNutritionMannequinProfiles = profileApi.list;
  root.getNutritionMannequinProfile = profileApi.get;
  profileApi.register({
    id: 'makehuman-mass-fat',
    label: 'MakeHuman · masse grasse',
    sourceHtml: 'Source de données/Mannequin 3D _ masse grasse.html',
    apiVersion: 1,
    default: true,
    createComparison,
    compositionLimits: nutritionMannequinCompositionLimits
  });
  root.nutritionMannequinCompositionLimits = profile => {
    const active = profileApi.active();
    return (active?.compositionLimits || nutritionMannequinCompositionLimits)(profile);
  };
  root.createNutritionMannequinComparison = (container, initial = {}) => {
    const id = initial.profileId || root.NUTRITION_MANNEQUIN_SELECTED_PROFILE || root.NUTRITION_MANNEQUIN_DEFAULT_PROFILE;
    const active = profileApi.get(id);
    if (!active) throw new Error(`Profil de mannequin inconnu : ${id}.`);
    return active.createComparison(container, initial);
  };
})(window);
