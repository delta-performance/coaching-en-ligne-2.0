// Terrain de sport interactif pour les parcours des séances énergétiques.
(() => {
  const fields = [
    { id: 'rugby', label: 'Rugby', length: 110, width: 70, surface: 'grass' },
    { id: 'football', label: 'Football', length: 105, width: 68, surface: 'grass' },
    { id: 'basketball', label: 'Basketball', length: 28, width: 15, surface: 'wood' },
    { id: 'handball', label: 'Handball', length: 40, width: 20, surface: 'wood' },
    { id: 'volleyball', label: 'Volleyball', length: 18, width: 9, surface: 'wood' },
    { id: 'tennis', label: 'Tennis', length: 23.77, width: 10.97, surface: 'court' },
    { id: 'natation', label: 'Natation', length: 50, width: 25, surface: 'water' },
    { id: 'athletisme', label: 'Athlétisme', length: 400, width: 80, surface: 'track' },
    { id: 'generic', label: 'Terrain générique', length: 100, width: 60, surface: 'grass' }
  ];
  const fieldById = Object.fromEntries(fields.map(field => [field.id, field]));
  window.ENERGETIC_FIELD_OPTIONS = fields;

  let editorState = null;

  function fieldFor(id) {
    return fieldById[id] || fieldById.generic;
  }

  function canvasContext(canvas) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(width / 1000, 0, 0, height / 560, 0, 0);
    return ctx;
  }

  function strokeRect(ctx, x, y, w, h, color = '#eef7ee', lineWidth = 3) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(x, y, w, h);
  }

  function line(ctx, x1, y1, x2, y2, color = '#eef7ee', lineWidth = 3, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function circle(ctx, x, y, radius, color = '#eef7ee', lineWidth = 3) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  function paintField(ctx, type) {
    const field = fieldFor(type);
    const plot = { x: 42, y: 36, w: 916, h: 488 };
    const color = field.surface === 'water' ? '#0c4260' :
      field.surface === 'wood' ? '#b88650' :
      field.surface === 'court' ? '#267050' :
      field.surface === 'track' ? '#9c4b3d' : '#174c32';
    const marking = '#f1f5e9';

    ctx.fillStyle = '#101719';
    ctx.fillRect(0, 0, 1000, 560);
    ctx.fillStyle = color;
    ctx.fillRect(plot.x, plot.y, plot.w, plot.h);

    if (field.surface === 'grass') {
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.025)';
        ctx.fillRect(plot.x + i * plot.w / 10, plot.y, plot.w / 10, plot.h);
      }
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokeRect(ctx, plot.x, plot.y, plot.w, plot.h, marking, 3);

    if (type === 'rugby') {
      const xAt = metres => plot.x + metres / field.length * plot.w;
      [5, 22, 55, 88, 105].forEach((metres, i) => line(ctx, xAt(metres), plot.y, xAt(metres), plot.y + plot.h, marking, i === 0 || i === 2 || i === 4 ? 3 : 2));
      [45, 65].forEach(metres => line(ctx, xAt(metres), plot.y, xAt(metres), plot.y + plot.h, 'rgba(241,245,233,.55)', 2, [8, 8]));
      [0, 100].forEach(metres => line(ctx, xAt(metres), plot.y + plot.h * .42, xAt(metres), plot.y + plot.h * .58, '#f4dc9b', 7));
    } else if (type === 'football') {
      line(ctx, 500, plot.y, 500, plot.y + plot.h, marking);
      circle(ctx, 500, 280, 78, marking);
      circle(ctx, 500, 280, 4, marking, 5);
      [0, 1].forEach(side => {
        const x = side ? plot.x + plot.w - 150 : plot.x;
        strokeRect(ctx, x, plot.y + 122, 150, 244, marking, 3);
        const goalX = side ? plot.x + plot.w - 70 : plot.x;
        strokeRect(ctx, goalX, plot.y + 196, 70, 96, marking, 3);
        circle(ctx, side ? plot.x + plot.w - 106 : plot.x + 106, 280, 4, marking, 5);
      });
    } else if (type === 'basketball') {
      line(ctx, 500, plot.y, 500, plot.y + plot.h, marking);
      circle(ctx, 500, 280, 70, marking);
      [0, 1].forEach(side => {
        const x = side ? plot.x + plot.w : plot.x;
        const boxX = side ? plot.x + plot.w - 165 : plot.x;
        strokeRect(ctx, boxX, plot.y + 145, 165, 198, marking);
        circle(ctx, side ? x - 165 : x + 165, 280, 54, marking);
        ctx.strokeStyle = marking;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(side ? x - 38 : x + 38, 280, 190, side ? Math.PI / 2 : -Math.PI / 2, side ? Math.PI * 1.5 : Math.PI / 2, !side);
        ctx.stroke();
      });
    } else if (type === 'handball') {
      line(ctx, 500, plot.y, 500, plot.y + plot.h, marking);
      circle(ctx, 500, 280, 8, marking);
      [0, 1].forEach(side => {
        const x = side ? plot.x + plot.w : plot.x;
        const goalX = side ? x - 24 : x;
        strokeRect(ctx, goalX, 245, 24, 70, '#f4dc9b', 4);
        ctx.strokeStyle = marking;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, 280, 116, side ? Math.PI / 2 : -Math.PI / 2, side ? Math.PI * 1.5 : Math.PI / 2, !side);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, 280, 62, side ? Math.PI / 2 : -Math.PI / 2, side ? Math.PI * 1.5 : Math.PI / 2, !side);
        ctx.stroke();
      });
    } else if (type === 'volleyball') {
      line(ctx, 500, plot.y, 500, plot.y + plot.h, '#f4dc9b', 5);
      line(ctx, 390, plot.y, 390, plot.y + plot.h, marking, 2);
      line(ctx, 610, plot.y, 610, plot.y + plot.h, marking, 2);
    } else if (type === 'tennis') {
      const x = 176, y = 116, w = 648, h = 328;
      strokeRect(ctx, x, y, w, h, marking);
      strokeRect(ctx, x + 58, y, w - 116, h, marking, 2);
      line(ctx, 500, y, 500, y + h, marking, 3);
      line(ctx, x + 58, 280, x + w - 58, 280, marking, 2);
      line(ctx, x + 58, y + 82, x + w - 58, y + 82, marking, 2);
      line(ctx, x + 58, y + h - 82, x + w - 58, y + h - 82, marking, 2);
    } else if (type === 'natation') {
      ctx.fillStyle = '#0d5879';
      ctx.fillRect(plot.x, plot.y, plot.w, plot.h);
      for (let i = 1; i < 8; i++) {
        line(ctx, plot.x, plot.y + i * plot.h / 8, plot.x + plot.w, plot.y + i * plot.h / 8, '#bceaf0', 2, [12, 9]);
      }
      [plot.x + 25, plot.x + plot.w - 25].forEach(x => line(ctx, x, plot.y, x, plot.y + plot.h, '#d8f5f5', 8));
    } else if (type === 'athletisme') {
      ctx.fillStyle = '#a64e3b';
      ctx.fillRect(plot.x, plot.y, plot.w, plot.h);
      const centerX = 500, centerY = 280;
      for (let i = 0; i < 7; i++) {
        ctx.strokeStyle = marking;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, 420 - i * 25, 205 - i * 17, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#194d34';
      ctx.beginPath();
      ctx.ellipse(centerX, centerY, 245, 96, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      line(ctx, 500, plot.y, 500, plot.y + plot.h, marking);
      circle(ctx, 500, 280, 72, marking);
    }
    return plot;
  }

  function pointOnCanvas(point) {
    return { x: point.x * 1000, y: point.y * 560 };
  }

  function paintPaths(ctx, paths) {
    (paths || []).forEach((path, index) => {
      const points = (path || []).filter(point => Number.isFinite(point?.x) && Number.isFinite(point?.y));
      if (!points.length) return;
      const px = points.map(pointOnCanvas);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (px.length > 1) {
        ctx.strokeStyle = 'rgba(4,15,11,.75)';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(px[0].x, px[0].y);
        px.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
        ctx.stroke();
        ctx.strokeStyle = '#ffe36e';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(px[0].x, px[0].y);
        px.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
        ctx.stroke();
        const last = px[px.length - 1];
        const previous = px[px.length - 2];
        const angle = Math.atan2(last.y - previous.y, last.x - previous.x);
        ctx.fillStyle = '#ffe36e';
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(last.x - 20 * Math.cos(angle - .45), last.y - 20 * Math.sin(angle - .45));
        ctx.lineTo(last.x - 20 * Math.cos(angle + .45), last.y - 20 * Math.sin(angle + .45));
        ctx.closePath();
        ctx.fill();
      }
      px.forEach((point, pointIndex) => {
        ctx.fillStyle = pointIndex === 0 ? '#fff' : '#ffe36e';
        ctx.beginPath();
        ctx.arc(point.x, point.y, pointIndex === 0 ? 8 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      if (px.length === 1) {
        ctx.fillStyle = '#ffe36e';
        ctx.font = '800 18px sans-serif';
        ctx.fillText(`P${index + 1}`, px[0].x + 12, px[0].y - 12);
      }
    });
  }

  function drawEnergeticField(canvas, type, trace) {
    const ctx = canvasContext(canvas);
    if (!ctx) return;
    paintField(ctx, type);
    paintPaths(ctx, trace?.paths || []);
  }

  function canvasPoint(event, canvas) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    };
  }

  function traceDistance(paths, type) {
    const field = fieldFor(type);
    let total = 0;
    (paths || []).forEach(path => {
      for (let i = 1; i < path.length; i++) {
        const dx = (path[i].x - path[i - 1].x) * 1000 * field.length / 916;
        const dy = (path[i].y - path[i - 1].y) * 560 * field.width / 488;
        total += Math.hypot(dx, dy);
      }
    });
    return Math.round(total);
  }

  function paintEditor() {
    if (!editorState) return;
    const canvas = document.getElementById('energetic-field-canvas');
    if (!canvas) return;
    drawEnergeticField(canvas, editorState.fieldType, { paths: editorState.paths });
    const field = fieldFor(editorState.fieldType);
    const result = document.getElementById('energetic-field-distance');
    if (result) result.textContent = `${traceDistance(editorState.paths, editorState.fieldType)} m tracés / répétition · ${field.label}`;
  }

  function setTool(tool) {
    if (!editorState) return;
    editorState.tool = tool;
    document.querySelectorAll('[data-energetic-field-tool]').forEach(button => {
      const active = button.dataset.energeticFieldTool === tool;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function bindCanvas(canvas) {
    canvas.onpointerdown = event => {
      if (!editorState) return;
      event.preventDefault();
      canvas.setPointerCapture?.(event.pointerId);
      const point = canvasPoint(event, canvas);
      if (editorState.tool === 'plot') {
        editorState.paths.push([point]);
      } else {
        editorState.paths.push([point]);
        editorState.drawingIndex = editorState.paths.length - 1;
        editorState.drawingStart = point;
      }
      paintEditor();
    };
    canvas.onpointermove = event => {
      if (!editorState || editorState.drawingIndex == null) return;
      const path = editorState.paths[editorState.drawingIndex];
      const point = canvasPoint(event, canvas);
      if (editorState.tool === 'segment') {
        path.splice(0, path.length, editorState.drawingStart, point);
        paintEditor();
        return;
      }
      const last = path[path.length - 1];
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) > .0025) {
        path.push(point);
        paintEditor();
      }
    };
    const finish = () => {
      if (editorState) editorState.drawingIndex = null;
    };
    canvas.onpointerup = finish;
    canvas.onpointercancel = finish;
    canvas.onlostpointercapture = finish;
  }

  window.openEnergeticFieldTrace = function(exerciseIndex) {
    const exercise = typeof editorExos !== 'undefined' ? editorExos[exerciseIndex] : null;
    if (!exercise) return;
    const rawFieldType = exercise.fieldType || exercise.fieldTrace?.fieldType || document.getElementById('ed-energetic-terrain')?.value || 'rugby';
    const fieldType = fieldById[rawFieldType] ? rawFieldType : 'generic';
    const saved = exercise.fieldTrace || {};
    editorState = {
      exerciseIndex,
      fieldType,
      paths: JSON.parse(JSON.stringify(saved.paths || [])),
      drawingIndex: null,
      tool: 'route'
    };
    const select = document.getElementById('energetic-field-type');
    if (select) select.value = fieldType;
    const modal = document.getElementById('modal-energetic-field');
    modal?.classList.remove('hidden');
    const canvas = document.getElementById('energetic-field-canvas');
    if (canvas) bindCanvas(canvas);
    setTool('route');
    requestAnimationFrame(paintEditor);
  };

  window.setEnergeticFieldTool = setTool;
  window.clearEnergeticFieldTrace = function() {
    if (!editorState) return;
    editorState.paths = [];
    editorState.drawingIndex = null;
    paintEditor();
  };
  window.undoEnergeticFieldTrace = function() {
    if (!editorState) return;
    editorState.paths.pop();
    editorState.drawingIndex = null;
    paintEditor();
  };
  window.closeEnergeticFieldTrace = function(save) {
    if (!editorState) return;
    const state = editorState;
    const modal = document.getElementById('modal-energetic-field');
    modal?.classList.add('hidden');
    if (save) {
      const exercise = typeof editorExos !== 'undefined' ? editorExos[state.exerciseIndex] : null;
      if (exercise) {
        const distance = traceDistance(state.paths, state.fieldType);
        exercise.fieldType = state.fieldType;
        exercise.fieldTrace = { fieldType: state.fieldType, paths: state.paths, distanceM: distance };
        if (distance > 0) {
          exercise.energyTarget = String(distance);
          exercise.energyUnit = 'm';
        }
        if (typeof markEditorDirty === 'function') markEditorDirty();
        if (typeof renderEditorExos === 'function') renderEditorExos();
      }
    }
    editorState = null;
  };

  window.renderEnergeticFieldPreviews = function(root = document) {
    root.querySelectorAll?.('canvas.energetic-field-preview').forEach(canvas => {
      let trace = {};
      try { trace = JSON.parse(canvas.dataset.trace || '{}'); } catch (error) {}
      drawEnergeticField(canvas, canvas.dataset.fieldType || trace.fieldType || 'rugby', trace);
    });
  };

  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('energetic-field-type');
    if (select) {
      select.innerHTML = fields.map(field => `<option value="${field.id}">${field.label}</option>`).join('');
      select.addEventListener('change', () => {
      if (!editorState) return;
      editorState.fieldType = select.value;
      paintEditor();
      });
    }
    window.addEventListener('resize', paintEditor);
  });
})();
