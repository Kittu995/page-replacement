/* Browser-side simulation engines for static hosting. */

(() => {
  "use strict";

  function parseInteger(value, name, min, max) {
    const text = String(value).trim();
    if (!/^-?\d+$/.test(text)) {
      throw new Error(`${name} must be a valid integer.`);
    }

    const parsed = Number(text);
    if (!Number.isSafeInteger(parsed)) {
      throw new Error(`${name} must be a valid integer.`);
    }
    if (parsed < min || parsed > max) {
      throw new Error(`${name} must be between ${min} and ${max} (got ${parsed}).`);
    }
    return parsed;
  }

  function parseSequence(value, name, maxValue, maxLength) {
    const text = String(value).trim();
    if (!text) throw new Error(`${name} cannot be empty.`);

    const tokens = text.split(/[\s,;]+/);
    const values = tokens.map((token) => {
      if (!/^-?\d+$/.test(token)) {
        throw new Error(
          `Invalid token '${token}' in ${name}. Please enter integers separated by spaces or commas.`
        );
      }
      const parsed = Number(token);
      if (!Number.isSafeInteger(parsed)) {
        throw new Error(`${name} contains an integer outside the supported range.`);
      }
      if (parsed < 0) {
        throw new Error(`${name} contains ${parsed}, which is below the minimum allowed value (0).`);
      }
      if (parsed > maxValue) {
        throw new Error(`${name} contains ${parsed}, which exceeds the maximum allowed value (${maxValue}).`);
      }
      return parsed;
    });

    if (values.length > maxLength) {
      throw new Error(`${name} cannot exceed ${maxLength} items (got ${values.length}).`);
    }
    return values;
  }

  function buildPageResult(algorithm, referenceString, numFrames, steps, faults, hits) {
    const total = referenceString.length;
    const hitRatio = total ? Math.round((hits / total) * 10000) / 10000 : 0;
    const faultRatio = total ? Math.round((faults / total) * 10000) / 10000 : 0;
    return {
      algorithm,
      num_frames: numFrames,
      total_references: total,
      total_faults: faults,
      total_hits: hits,
      hit_ratio: hitRatio,
      fault_ratio: faultRatio,
      hit_percentage: Math.round(hitRatio * 10000) / 100,
      fault_percentage: Math.round(faultRatio * 10000) / 100,
      steps,
    };
  }

  function simulatePagesWith(referenceString, numFrames, algorithm) {
    const frames = Array(numFrames).fill(null);
    const lastUsed = Array(numFrames).fill(-1);
    const loadedAt = Array(numFrames).fill(-1);
    const steps = [];
    let nextReplaceSlot = 0;
    let faults = 0;
    let hits = 0;

    referenceString.forEach((page, index) => {
      let slot = frames.indexOf(page);
      let replacedPage = null;
      let status;

      if (slot !== -1) {
        hits += 1;
        status = "HIT";
        if (algorithm === "LRU") lastUsed[slot] = index;
      } else {
        faults += 1;
        status = "FAULT";
        slot = frames.indexOf(null);

        if (slot === -1) {
          if (algorithm === "FIFO") {
            slot = nextReplaceSlot;
            nextReplaceSlot = (nextReplaceSlot + 1) % numFrames;
          } else if (algorithm === "LRU") {
            slot = lastUsed.indexOf(Math.min(...lastUsed));
          } else {
            let farthestNextUse = -1;
            let oldestLoad = Infinity;
            slot = 0;
            frames.forEach((candidate, candidateSlot) => {
              const nextUse = referenceString.indexOf(candidate, index + 1);
              const distance = nextUse === -1 ? Infinity : nextUse;
              if (distance > farthestNextUse ||
                  (distance === farthestNextUse && loadedAt[candidateSlot] < oldestLoad)) {
                farthestNextUse = distance;
                oldestLoad = loadedAt[candidateSlot];
                slot = candidateSlot;
              }
            });
          }
          replacedPage = frames[slot];
        }

        frames[slot] = page;
        if (algorithm === "LRU") lastUsed[slot] = index;
        if (algorithm === "Optimal") loadedAt[slot] = index;
      }

      steps.push({
        step: index + 1,
        page,
        frames: [...frames],
        status,
        replaced_page: replacedPage,
        target_slot: slot,
      });
    });

    return buildPageResult(algorithm, referenceString, numFrames, steps, faults, hits);
  }

  function comparePageAlgorithms(rawReferenceString, rawNumFrames) {
    const referenceString = parseSequence(rawReferenceString, "Reference string", 999, 200);
    const numFrames = parseInteger(rawNumFrames, "Number of frames", 1, 12);
    const names = ["FIFO", "LRU", "Optimal"];
    const results = Object.fromEntries(
      names.map((name) => [name, simulatePagesWith(referenceString, numFrames, name)])
    );
    const frameCounts = Array.from({ length: 8 }, (_, index) => index + 1);
    const faults = Object.fromEntries(
      names.map((name) => [
        name,
        frameCounts.map((count) => simulatePagesWith(referenceString, count, name).total_faults),
      ])
    );
    const beladyTransitions = [];
    for (let index = 0; index < frameCounts.length - 1; index += 1) {
      if (faults.FIFO[index + 1] > faults.FIFO[index]) {
        beladyTransitions.push({
          from_frames: frameCounts[index],
          to_frames: frameCounts[index + 1],
          from_faults: faults.FIFO[index],
          to_faults: faults.FIFO[index + 1],
        });
      }
    }
    const sweep = {
      frame_counts: frameCounts,
      faults,
      belady_detected: beladyTransitions.length > 0,
      belady_transitions: beladyTransitions,
    };

    const faultCounts = Object.fromEntries(
      names.map((name) => [name, results[name].total_faults])
    );
    const minFaults = Math.min(...Object.values(faultCounts));
    const bestAlgorithms = names.filter((name) => faultCounts[name] === minFaults);
    const headline = bestAlgorithms.length === 1
      ? `${bestAlgorithms[0]} performed best with ${minFaults} page faults at ${numFrames} frames.`
      : `${bestAlgorithms.join(" and ")} tied for fewest page faults (${minFaults}) at ${numFrames} frames.`;
    const reasons = [];
    if (faultCounts.Optimal <= faultCounts.LRU && faultCounts.Optimal <= faultCounts.FIFO) {
      reasons.push(
        `Optimal establishes the theoretical minimum (${faultCounts.Optimal} faults) by looking ahead and evicting the page needed farthest in the future.`
      );
    }
    if (faultCounts.LRU < faultCounts.FIFO) {
      reasons.push(
        `Among practical online algorithms, LRU (${faultCounts.LRU} faults) outperformed FIFO (${faultCounts.FIFO} faults) by retaining recently referenced pages (exploiting temporal locality).`
      );
    } else if (faultCounts.LRU === faultCounts.FIFO) {
      reasons.push(
        `LRU and FIFO produced equal faults (${faultCounts.LRU}) on this workload because eviction order matched recent usage.`
      );
    } else {
      reasons.push(
        `FIFO (${faultCounts.FIFO} faults) slightly outperformed LRU (${faultCounts.LRU} faults) on this specific access pattern because older pages happened to be reused less soon.`
      );
    }
    if (sweep.belady_detected) {
      const first = beladyTransitions[0];
      reasons.push(
        `Belady's Anomaly detected in FIFO: increasing frames from ${first.from_frames} to ${first.to_frames} increased faults from ${first.from_faults} to ${first.to_faults}.`
      );
    }

    return {
      reference_string: referenceString,
      num_frames: numFrames,
      results,
      frame_sweep: sweep,
      summary: {
        best_algorithms: bestAlgorithms,
        min_faults: minFaults,
        headline,
        explanation: reasons.join(" "),
      },
    };
  }

  function buildDiskResult(algorithm, queue, initialHead, maxCylinder, visits, direction) {
    const steps = [];
    const headPath = [initialHead];
    const servicingSequence = [];
    let current = initialHead;
    let cumulative = 0;

    visits.forEach(([target, isBoundary], index) => {
      const distance = Math.abs(target - current);
      cumulative += distance;
      headPath.push(target);
      if (!isBoundary) servicingSequence.push(target);
      steps.push({
        step: index + 1,
        current_position: current,
        next_position: target,
        movement_distance: distance,
        cumulative_seek: cumulative,
        is_boundary: isBoundary,
      });
      current = target;
    });

    const result = {
      algorithm,
      initial_head: initialHead,
      max_cylinder: maxCylinder,
      request_count: queue.length,
      servicing_sequence: servicingSequence,
      head_path: headPath,
      total_seek_distance: cumulative,
      average_seek_distance: queue.length
        ? Math.round((cumulative / queue.length) * 100) / 100
        : 0,
      steps,
    };
    if (direction !== undefined) result.direction = direction;
    return result;
  }

  function simulateDiskAlgorithms(queue, initialHead, maxCylinder, direction) {
    const fcfsVisits = queue.map((cylinder) => [cylinder, false]);
    const pending = [...queue];
    const sstfVisits = [];
    let current = initialHead;
    while (pending.length) {
      let closestIndex = 0;
      for (let index = 1; index < pending.length; index += 1) {
        if (Math.abs(pending[index] - current) < Math.abs(pending[closestIndex] - current)) {
          closestIndex = index;
        }
      }
      const target = pending.splice(closestIndex, 1)[0];
      sstfVisits.push([target, false]);
      current = target;
    }

    const scanVisits = [];
    if (direction === "up") {
      const upRequests = queue.filter((cylinder) => cylinder >= initialHead).sort((a, b) => a - b);
      const downRequests = queue.filter((cylinder) => cylinder < initialHead).sort((a, b) => b - a);
      upRequests.forEach((cylinder) => scanVisits.push([cylinder, false]));
      if (downRequests.length) {
        if (!upRequests.length || upRequests[upRequests.length - 1] !== maxCylinder) {
          scanVisits.push([maxCylinder, true]);
        }
        downRequests.forEach((cylinder) => scanVisits.push([cylinder, false]));
      }
    } else {
      const downRequests = queue.filter((cylinder) => cylinder <= initialHead).sort((a, b) => b - a);
      const upRequests = queue.filter((cylinder) => cylinder > initialHead).sort((a, b) => a - b);
      downRequests.forEach((cylinder) => scanVisits.push([cylinder, false]));
      if (upRequests.length) {
        if (!downRequests.length || downRequests[downRequests.length - 1] !== 0) {
          scanVisits.push([0, true]);
        }
        upRequests.forEach((cylinder) => scanVisits.push([cylinder, false]));
      }
    }

    const results = {
      FCFS: buildDiskResult("FCFS", queue, initialHead, maxCylinder, fcfsVisits),
      SSTF: buildDiskResult("SSTF", queue, initialHead, maxCylinder, sstfVisits),
      SCAN: buildDiskResult("SCAN", queue, initialHead, maxCylinder, scanVisits, direction),
    };
    const seeks = Object.fromEntries(
      Object.entries(results).map(([name, result]) => [name, result.total_seek_distance])
    );
    const minSeek = Math.min(...Object.values(seeks));
    const bestAlgorithms = Object.keys(results).filter((name) => seeks[name] === minSeek);
    const headline = bestAlgorithms.length === 1
      ? `${bestAlgorithms[0]} achieved the lowest total seek distance (${minSeek} cylinders).`
      : `${bestAlgorithms.join(" and ")} tied with the lowest total seek distance (${minSeek} cylinders).`;
    const reasons = [];
    if (seeks.SSTF <= seeks.SCAN && seeks.SSTF <= seeks.FCFS) {
      reasons.push(
        `SSTF minimized head travel (${seeks.SSTF} cylinders) by greedily selecting the nearest pending track at every step.`
      );
    }
    if (seeks.SCAN < seeks.FCFS) {
      reasons.push(
        `SCAN (${seeks.SCAN} cylinders, initially moving ${direction}) significantly beat FCFS (${seeks.FCFS} cylinders) by servicing requests in a single elevator sweep instead of jumping back and forth.`
      );
    } else if (seeks.SCAN === seeks.FCFS) {
      reasons.push(
        `SCAN and FCFS yielded the same seek distance (${seeks.SCAN} cylinders) for this queue ordering.`
      );
    } else {
      reasons.push(
        `FCFS (${seeks.FCFS} cylinders) beat SCAN (${seeks.SCAN} cylinders) here because the arrival order already aligned closely with head movement while SCAN traveled to the boundary.`
      );
    }
    if (seeks.FCFS > minSeek && seeks.FCFS > 0) {
      const improvement = Math.round(((seeks.FCFS - minSeek) / seeks.FCFS) * 1000) / 10;
      reasons.push(
        `Compared to FCFS, the best algorithm reduced total head movement by ${improvement}%.`
      );
    }

    return {
      request_queue: queue,
      initial_head: initialHead,
      max_cylinder: maxCylinder,
      direction,
      results,
      summary: {
        best_algorithms: bestAlgorithms,
        min_seek_distance: minSeek,
        headline,
        explanation: reasons.join(" "),
      },
    };
  }

  function compareDiskAlgorithms(rawQueue, rawInitialHead, rawMaxCylinder, rawDirection) {
    const maxCylinder = parseInteger(rawMaxCylinder, "Maximum cylinder", 10, 9999);
    const initialHead = parseInteger(rawInitialHead, "Initial head position", 0, maxCylinder);
    const queue = parseSequence(rawQueue, "Disk request queue", maxCylinder, 100);
    const direction = String(rawDirection).trim().toLowerCase();
    if (direction !== "up" && direction !== "down") {
      throw new Error("SCAN direction must be 'up' (toward max cylinder) or 'down' (toward 0).");
    }
    return simulateDiskAlgorithms(queue, initialHead, maxCylinder, direction);
  }

  function createRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getSeed(rawSeed) {
    if (rawSeed !== null && rawSeed !== undefined && String(rawSeed).trim() !== "") {
      const text = String(rawSeed).trim();
      if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(Number(text))) {
        throw new Error("Seed must be an integer or left blank.");
      }
      return Number(text);
    }
    if (window.crypto && window.crypto.getRandomValues) {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      return (values[0] % 999999) + 1;
    }
    return Math.floor(Math.random() * 999999) + 1;
  }

  function generatePageReference(rawLength, rawRange, rawLocality, rawSeed) {
    const length = parseInteger(rawLength, "Reference length", 1, 200);
    const pageRange = parseInteger(rawRange, "Page range", 1, 50);
    const locality = parseInteger(rawLocality, "Locality percentage", 0, 100);
    const seed = getSeed(rawSeed);
    const random = createRandom(seed);
    const randomInt = (max) => Math.floor(random() * max);
    const windowSize = Math.min(
      pageRange,
      Math.max(2, Math.min(4, pageRange >= 4 ? Math.floor(pageRange / 2) : pageRange))
    );
    let center = randomInt(pageRange);
    let workingSet = Array.from({ length: windowSize }, (_, offset) => (center + offset) % pageRange);
    const references = [];
    const shiftInterval = Math.max(4, Math.floor(length / 4));

    for (let step = 0; step < length; step += 1) {
      if (step > 0 && step % shiftInterval === 0 && pageRange > windowSize) {
        center = randomInt(pageRange);
        workingSet = Array.from({ length: windowSize }, (_, offset) => (center + offset) % pageRange);
      }
      const page = random() * 100 < locality
        ? workingSet[randomInt(workingSet.length)]
        : randomInt(pageRange);
      references.push(page);
    }
    return { reference_string: references, seed, length, page_range: pageRange, locality };
  }

  function generateDiskQueue(rawLength, rawMaxCylinder, rawSeed, rawInitialHead) {
    const length = parseInteger(rawLength, "Queue length", 1, 100);
    const maxCylinder = parseInteger(rawMaxCylinder, "Maximum cylinder", 10, 9999);
    const seed = getSeed(rawSeed);
    const random = createRandom(seed);
    const randomInt = (max) => Math.floor(random() * (max + 1));
    const queue = Array.from({ length }, () => randomInt(maxCylinder));
    const initialHead = rawInitialHead === null || rawInitialHead === undefined ||
      String(rawInitialHead).trim() === ""
      ? randomInt(maxCylinder)
      : parseInteger(rawInitialHead, "Initial head position", 0, maxCylinder);
    return { request_queue: queue, initial_head: initialHead, max_cylinder: maxCylinder, length, seed };
  }

  window.OSSIM = {
    comparePageAlgorithms,
    compareDiskAlgorithms,
    generatePageReference,
    generateDiskQueue,
  };
})();
