/**
 * lib/riesgo-patrones.mjs — la regla que decide si una historia toca riesgo (US-149 · UC-14902).
 *
 * Son datos, no código: ampliar la regla es añadir un patrón aquí y subir la versión. Lo que va
 * detrás de «export default» es JSON estricto, porque el servidor lee este mismo fichero
 * (server/riesgo_historia.py) y los dos tienen que decidir lo mismo (tests/test_riesgo_historia.py).
 *
 * Además de estas cuatro reglas, cuentan las dos clases del radio de impacto con sus reglas por
 * defecto (lib/impact-radius.mjs): contrato de API y migración de datos.
 *
 *   no_cuentan   ficheros que no se miran: pruebas, datos de prueba y documentación (un fichero
 *                dentro de una carpeta de migraciones sí cuenta siempre).
 *   pantallas    ficheros de interfaz: las reglas con «en_pantallas: false» no miran su contenido.
 *   reglas       cada una con sus rutas (globs, como en .gitignore) y su contenido (expresiones que
 *                se buscan en las líneas añadidas y en las quitadas; «i» = sin distinguir
 *                mayúsculas). Solo se usan construcciones que entienden igual JavaScript y Python.
 *                La clave de servicio cuenta también en una pantalla: allí se salta RLS en el
 *                navegador de cualquiera.
 *
 * Laravel (UC-15303, versión 2026-12-07.1): los borrados de Eloquent, del constructor de consultas y
 * de Storage (->delete(…), ->forceDelete…, ::destroy(…), ->truncate()), Route::delete, Schema::drop…
 * y $table->drop…; las Policies (con mayúscula, como las crea Laravel), Gate::…, ->can(, ->cannot(
 * y ->authorize(. Los *Test.php no cuentan. La regla es textual: un ->delete() en un comentario
 * también cuenta.
 * Versión 2026-12-07.2 (hallazgos de la revisión por riesgo de US-153): solo los sembradores y las
 * factorías de database/ no cuentan (src/factories/ sí); cuentan los borrados estáticos y sus variantes
 * (::truncate(, Storage::delete(, DB::delete(, ::forceDestroy(, ->deleteOrFail(, ->deleteDirectory();
 * y las plantillas Blade no son pantallas: se pintan en el servidor y sus @can, @cannot y @canany
 * deciden qué datos recibe quien las ve.
 */
export default {
  "version": "2026-12-07.2",
  "no_cuentan": [
    "**/tests/**", "**/test/**", "**/__tests__/**", "**/e2e/**", "**/fixtures/**", "**/seeds/**",
    "**/*.test.*", "**/*.spec.*", "**/test_*.py", "**/*_test.py", "**/*_test.go", "**/*_test.dart",
    "**/*Test.php", "**/database/seeders/**", "**/database/factories/**",
    "**/*.md", "**/*.markdown", "**/*.mdx", "**/*.txt", "**/*.rst", "/doc/**", "/docs/**"
  ],
  "pantallas": [
    "**/*.tsx", "**/*.jsx", "**/*.vue", "**/*.svelte", "**/*.astro", "**/*.html",
    "**/*.css", "**/*.scss", "**/*.sass", "**/*.less",
    "**/presentation/**/*.dart", "**/widgets/**/*.dart", "**/screens/**/*.dart", "**/pages/**/*.dart"
  ],
  "reglas": [
    {
      "id": "politica_de_acceso",
      "etiqueta": "política de acceso",
      "en_pantallas": false,
      "rutas": ["**/policies/**", "**/rls/**", "**/*.rules"],
      "contenido": [
        {"re": "\\b(create|alter|drop)\\s+policy\\b", "flags": "i"},
        {"re": "\\b(enable|disable|force|no\\s+force)\\s+row\\s+level\\s+security\\b", "flags": "i"},
        {"re": "\\bgrant\\s+(all|select|insert|update|delete|truncate|references|trigger|usage|execute|connect|create)\\b", "flags": "i"},
        {"re": "\\brevoke\\s+(all|select|insert|update|delete|truncate|references|trigger|usage|execute|connect|create)\\b", "flags": "i"},
        {"re": "\\bsecurity\\s+definer\\b", "flags": "i"},
        {"re": "\\bauth\\.(uid|role|jwt)\\(\\)", "flags": "i"}
      ]
    },
    {
      "id": "clave_de_servicio",
      "etiqueta": "clave de servicio",
      "en_pantallas": true,
      "rutas": [],
      "contenido": [
        {"re": "\\bservice_role\\b|SERVICE_ROLE_KEY", "flags": ""}
      ]
    },
    {
      "id": "permisos",
      "etiqueta": "cambio de permisos",
      "en_pantallas": false,
      "rutas": ["**/permissions/**", "**/roles/**", "**/rbac/**", "**/acl/**", "**/Policies/**"],
      "contenido": [
        {"re": "\\b(has|require|check|assign|set|grant|revoke)_?roles?\\b", "flags": "i"},
        {"re": "\\b(is_?admin|is_?owner|is_?super_?admin)\\b", "flags": "i"},
        {"re": "\\b(create|alter|drop)\\s+role\\b", "flags": "i"},
        {"re": "\\b(project|org|organization|team|workspace|board)_?members?(hips?)?\\b", "flags": "i"},
        {"re": "\\b_?require_?membership", "flags": "i"},
        {"re": "\\bpermissions?\\s*[:=]", "flags": "i"},
        {"re": "\\bGate::(define|allows|denies|authorize|check|any|none|before|after|policy|inspect)\\(", "flags": ""},
        {"re": "->(can|cannot|authorize)\\(", "flags": ""},
        {"re": "@(can|cannot|canany)\\s*\\(", "flags": ""}
      ]
    },
    {
      "id": "pagos",
      "etiqueta": "llamada de pagos",
      "en_pantallas": true,
      "rutas": ["**/billing/**", "**/payments/**", "**/payment/**", "**/checkout/**", "**/stripe/**", "**/stripe-*/**", "**/stripe_*/**"],
      "contenido": [
        {"re": "\\bstripe\\b|@stripe/", "flags": "i"},
        {"re": "\\b(paypal|braintree|adyen|redsys|mollie|lemonsqueezy|squareup)\\b", "flags": "i"},
        {"re": "\\bpayment_?intents?\\b|\\bcheckout\\.sessions\\b", "flags": "i"},
        {"re": "\\b(charges|refunds|payouts|transfers|invoices)\\.create\\b", "flags": "i"},
        {"re": "\\bsubscriptions\\.(create|update|cancel|del)\\b", "flags": "i"}
      ]
    },
    {
      "id": "borrado",
      "etiqueta": "borrado de datos",
      "en_pantallas": false,
      "rutas": [],
      "contenido": [
        {"re": "\\bdelete\\s+from\\b", "flags": "i"},
        {"re": "\\bdrop\\s+(table|schema|database|column|view|materialized\\s+view)\\b", "flags": "i"},
        {"re": "\\btruncate\\s+table\\b|^\\s*truncate\\s+[\\w.\"]+", "flags": "i"},
        {"re": "@\\w+\\.delete\\(", "flags": ""},
        {"re": "\\b(app|router|server|api)\\.delete\\(\\s*['\"`]/", "flags": ""},
        {"re": "\\bexport\\s+(async\\s+)?function\\s+DELETE\\b", "flags": ""},
        {"re": "methods\\s*=\\s*\\[[^\\]]*['\"]DELETE['\"]", "flags": "i"},
        {"re": "\\.from\\([^)]*\\)\\s*\\.delete\\(|\\bdelete_?many\\b", "flags": "i"},
        {"re": "\\bRoute::delete\\(", "flags": ""},
        {"re": "->(delete\\w*|forceDelete\\w*|truncate)\\(", "flags": ""},
        {"re": "::(destroy|forceDestroy|truncate|delete\\w*)\\(", "flags": ""},
        {"re": "\\bSchema::drop\\w*\\(", "flags": ""},
        {"re": "\\$table->drop\\w*\\(", "flags": ""}
      ]
    }
  ]
};
