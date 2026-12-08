use hayro::{RenderCache, RenderSettings, hayro_interpret::InterpreterSettings, hayro_syntax::Pdf};
use std::sync::Arc;
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub struct Renderer(Pdf);
#[wasm_bindgen]
impl Renderer {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: Vec<u8>) -> Result<Self, String> {
        Pdf::new(Arc::new(bytes))
            .map(Self)
            .map_err(|_| "Could not render this PDF.".into())
    }
    pub fn page(&self, index: usize, dpi: u32) -> Result<Vec<u8>, String> {
        let page = self
            .0
            .pages()
            .get(index)
            .ok_or("Page number outside the document.")?;
        let scale = dpi as f32 / 72.;
        let (w, h) = page.render_dimensions();
        if !(1.0..=16384.0).contains(&(w * scale))
            || !(1.0..=16384.0).contains(&(h * scale))
            || w * h * scale * scale > 22_000_000.
        {
            return Err("Page is too large at this resolution. Choose a lower DPI.".into());
        }
        let settings = RenderSettings {
            x_scale: scale,
            y_scale: scale,
            bg_color: hayro::vello_cpu::color::palette::css::WHITE,
            ..Default::default()
        };
        let pix = hayro::render(
            page,
            &RenderCache::new(),
            &InterpreterSettings::default(),
            &settings,
        );
        let rgb: Vec<u8> = pix
            .data_as_u8_slice()
            .chunks_exact(4)
            .flat_map(|p| p[..3].iter().copied())
            .collect();
        let mut bytes = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, 88)
            .encode(
                &rgb,
                pix.width().into(),
                pix.height().into(),
                image::ExtendedColorType::Rgb8,
            )
            .map_err(|e| e.to_string())?;
        Ok(bytes)
    }
}
