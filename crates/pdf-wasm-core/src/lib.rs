use pdf_core::{Book, open, save};
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub fn inspect(bytes: &[u8], password: &str) -> Result<u32, String> {
    Ok(open(bytes, password)?.get_pages().len() as u32)
}
#[wasm_bindgen]
pub fn unlock(bytes: &[u8], password: &str) -> Result<Vec<u8>, String> {
    save(&mut open(bytes, password)?)
}
#[wasm_bindgen]
pub fn compress(bytes: &[u8], password: &str, preset: &str) -> Result<Vec<u8>, String> {
    pdf_core::compress(bytes, password, preset)
}
#[wasm_bindgen]
pub struct Builder(Book);
#[wasm_bindgen]
impl Builder {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self(Book::default())
    }
    pub fn append(
        &mut self,
        bytes: &[u8],
        password: &str,
        pages: &[u32],
        rotation: i32,
        turns: &[i32],
    ) -> Result<(), String> {
        self.0
            .append(open(bytes, password)?, pages, rotation, turns)
    }
    pub fn image(
        &mut self,
        bytes: &[u8],
        w: u32,
        h: u32,
        c: u8,
        pw: f32,
        ph: f32,
        margin: f32,
    ) -> Result<(), String> {
        self.0.image(bytes, w, h, c, pw, ph, margin)
    }
    pub fn finish(self) -> Result<Vec<u8>, String> {
        self.0.finish()
    }
}
