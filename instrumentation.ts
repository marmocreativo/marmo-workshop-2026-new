// Se ejecuta una vez al arrancar el servidor de Next.js.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Crea en segundo plano las miniaturas de las imágenes guardadas antes de que existieran.
  const { startThumbBackfill } = await import("./lib/thumbs");
  startThumbBackfill();
}
