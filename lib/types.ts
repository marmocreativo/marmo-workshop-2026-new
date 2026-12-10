import type { StudioMode } from "./modes";

export type Category = { id: string; slug: string; name: string; sort: number };

export type Modifier = {
  id: string;
  category_id: string;
  text: string;
  favorite: number;
  usage_count: number;
  parent_id: string | null;
  archived: number;
  is_public: number;
  /** Imagen analizada de la que salió el modificador (solo si nació de "Analizar imagen"). */
  origin_file: string | null;
  created_at: number;
  /** Resultados más recientes generados con este modificador (miniaturas). */
  thumbs?: string[];
};

export type CommunityModifier = { id: string; text: string; category: string; usage_count: number };

export type GenerationModifier = { modifier_id: string; text: string; /** Slug de la categoría (para su icono). */ category_slug?: string | null };

export type Generation = {
  id: string;
  model: string;
  kind: "image" | "video";
  free_text: string | null;
  prompt: string;
  source_file: string | null;
  source_deleted_at: number | null;
  is_public: number;
  source_public: number;
  aspect_ratio: string | null;
  cost_usd: number | null;
  /** Tokens que se cobraron por esta generación (0 si falló o fue en modo desarrollo). */
  tokens_spent?: number | null;
  result_file: string | null;
  status: "processing" | "done" | "error";
  error: string | null;
  /** Preset aplicado al generarla (si lo hubo). "" = el usuario quitó la relación con el preset. */
  preset_id?: string | null;
  /** 1 = marcado como favorito. */
  favorite?: number;
  /** Modo del Studio con el que se generó. */
  mode?: string | null;
  created_at: number;
  modifiers: GenerationModifier[];
};

/** Combinación guardada de modificadores y texto extra; la imagen es solo una portada. */
export type Preset = {
  id: string;
  name: string;
  free_text: string | null;
  ref_file: string | null;
  /** Mensaje que se muestra en un diálogo al elegir el preset (cómo usarlo, qué materiales subir...). */
  instructions: string | null;
  /** Archivos de los materiales (imágenes extra) del preset; se cargan en el Studio y se pueden editar. */
  materials: string[];
  /** Estudio Pro: categorías (slugs) que se toman de cada material, por nombre de archivo. */
  material_roles: Record<string, string[]>;
  modifier_ids: string[];
  /** Modo del Studio al que pertenece (filtro, ocio, producto, pro). */
  mode: StudioMode;
  /** 1 = favorito: aparece primero en la lista. */
  favorite: number;
  /** 1 = visible para la comunidad (otros pueden guardarlo en su biblioteca). */
  is_public: number;
  created_at: number;
  /** Resultados más recientes hechos con el preset (miniaturas) y cuántos son en total. */
  results?: { id: string; file: string }[];
  result_count?: number;
  /** Etiquetas (ids de PresetTag). */
  tag_ids: string[];
  /** Si es copia de un preset de la comunidad: id del original. */
  source_id?: string | null;
};

/** Etiqueta de presets definida por el administrador para un modo. */
/** Preset público visto desde el panel de administración. */
export type AdminPreset = Preset & { user_id: string; author: string; copies: number };

export type PresetTag = { id: string; mode: StudioMode; name: string; sort: number };

export type CommunityPreset = {
  id: string;
  name: string;
  mode: StudioMode;
  free_text: string | null;
  ref_file: string | null;
  modifiers: { text: string; category: string }[];
  tag_ids: string[];
  /** El usuario ya tiene una copia: no se muestra en su biblioteca. */
  saved?: boolean;
};

/** Imagen de referencia del usuario: id = una generación que la usa; deleted = en la papelera. */
export type SourceImage = { file: string; id: string; last: number; uses: number; deleted: number };
