// Simulates remote calls with latency and failures using only Node.js.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function remoteCall(service) {
  const latency = 100 + Math.floor(Math.random() * 400);
  await sleep(latency);
  if (Math.random() < 0.25) {
    throw new Error(`${service}: request timed out (${latency} ms)`);
  }
  return { service, latency };
}

async function withTimeout(promise, ms) {
  const deadline = sleep(ms).then(() => {
    throw new Error(`timeout after ${ms} ms`);
  });
  return Promise.race([promise, deadline]);
}

async function main() {
  const services = ['users', 'orders', 'payments', 'inventory'];
  const results = await Promise.allSettled(
    services.map((service) => withTimeout(remoteCall(service), 450))
  );

  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      console.log(`✔ ${services[index]} responded in ${result.value.latency} ms`);
    } else {
      console.log(`✘ ${services[index]} failed: ${result.reason.message}`);
    }
  }
}

main();
