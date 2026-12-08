use lopdf::{Document, Object, ObjectId, Stream, dictionary};
use std::collections::HashSet;

pub type Result<T> = std::result::Result<T, String>;
fn message(err: impl std::fmt::Display) -> String {
    err.to_string()
}

pub fn open(bytes: &[u8], password: &str) -> Result<Document> {
    let mut doc = Document::load_mem(bytes)
        .map_err(|_| "Cannot read this PDF. Check that it opens in a PDF reader.")?;
    if doc.is_encrypted() {
        doc.decrypt(password).map_err(|_| "PASSWORD_REQUIRED")?;
    }
    if doc.get_pages().is_empty() {
        return Err("This PDF contains no readable pages.".into());
    }
    Ok(doc)
}

pub fn save(doc: &mut Document) -> Result<Vec<u8>> {
    doc.prune_objects();
    doc.compress();
    let mut bytes = Vec::new();
    doc.save_modern(&mut bytes).map_err(message)?;
    Ok(bytes)
}

pub struct Book {
    doc: Document,
    tree: ObjectId,
    pages: Vec<Object>,
}
impl Default for Book {
    fn default() -> Self {
        let mut doc = Document::with_version("1.7");
        let tree = doc.new_object_id();
        let root = doc.add_object(dictionary! {"Type"=>"Catalog","Pages"=>tree});
        doc.trailer.set("Root", root);
        Self {
            doc,
            tree,
            pages: Vec::new(),
        }
    }
}
impl Book {
    pub fn append(
        &mut self,
        mut src: Document,
        selected: &[u32],
        rotation: i32,
        turns: &[i32],
    ) -> Result<()> {
        src.renumber_objects_with(self.doc.max_id + 1);
        let pages = src.get_pages();
        let order: Vec<u32> = if selected.is_empty() {
            pages.keys().copied().collect()
        } else {
            selected.to_vec()
        };
        let mut used = HashSet::new();
        for n in order {
            if !used.insert(n) {
                return Err("Select each page only once within a PDF.".into());
            }
            let id = *pages.get(&n).ok_or("Page number outside the document.")?;
            let mut page = src.get_dictionary(id).map_err(message)?.clone();
            let mut current = id;
            let mut seen = HashSet::new();
            while seen.insert(current) {
                let dict = src.get_dictionary(current).map_err(message)?;
                for key in ["Resources", "MediaBox", "CropBox", "Rotate"] {
                    if !page.has(key.as_bytes()) {
                        if let Ok(value) = dict.get(key.as_bytes()) {
                            page.set(key, value.clone());
                        }
                    }
                }
                match dict.get(b"Parent").and_then(Object::as_reference) {
                    Ok(parent) => current = parent,
                    Err(_) => break,
                }
            }
            let rotation = rotation + turns.get(n as usize - 1).copied().unwrap_or(0);
            if rotation != 0 {
                let old = page
                    .get(b"Rotate")
                    .and_then(|v| src.dereference(v))
                    .and_then(|(_, v)| v.as_i64())
                    .unwrap_or(0);
                page.set("Rotate", (old + rotation as i64).rem_euclid(360));
            }
            page.set("Parent", self.tree);
            src.set_object(id, page);
            self.pages.push(id.into());
        }
        self.doc.max_id = self.doc.max_id.max(src.max_id);
        self.doc.objects.extend(src.objects);
        Ok(())
    }
    pub fn image(
        &mut self,
        bytes: &[u8],
        width: u32,
        height: u32,
        components: u8,
        pw: f32,
        ph: f32,
        margin: f32,
    ) -> Result<()> {
        if width == 0 || height == 0 || pw <= margin * 2.0 || ph <= margin * 2.0 {
            return Err("Invalid image or page size.".into());
        }
        let color = match components {
            1 => "DeviceGray",
            3 => "DeviceRGB",
            _ => return Err("Unsupported JPEG color space.".into()),
        };
        let img = self.doc.add_object(Stream::new(dictionary!{"Type"=>"XObject","Subtype"=>"Image","Width"=>width,"Height"=>height,"BitsPerComponent"=>8,"ColorSpace"=>color,"Filter"=>"DCTDecode"},bytes.to_vec()));
        let scale = ((pw - margin * 2.0) / width as f32).min((ph - margin * 2.0) / height as f32);
        let (w, h) = (width as f32 * scale, height as f32 * scale);
        let content = format!(
            "q {w:.4} 0 0 {h:.4} {:.4} {:.4} cm /Photo Do Q",
            (pw - w) / 2.,
            (ph - h) / 2.
        );
        let stream = self
            .doc
            .add_object(Stream::new(dictionary! {}, content.into_bytes()));
        let page = self.doc.add_object(dictionary!{"Type"=>"Page","Parent"=>self.tree,"MediaBox"=>vec![0.into(),0.into(),pw.into(),ph.into()],"Resources"=>dictionary!{"XObject"=>dictionary!{"Photo"=>img}},"Contents"=>stream});
        self.pages.push(page.into());
        Ok(())
    }
    pub fn finish(mut self) -> Result<Vec<u8>> {
        self.doc.set_object(
            self.tree,
            dictionary! {"Type"=>"Pages","Count"=>self.pages.len() as i64,"Kids"=>self.pages},
        );
        save(&mut self.doc)
    }
}

pub fn compress(bytes: &[u8], password: &str, preset: &str) -> Result<Vec<u8>> {
    let mut doc = open(bytes, password)?;
    doc.trailer.remove(b"Info");
    if let Ok(catalog) = doc.catalog_mut() {
        catalog.remove(b"Metadata");
    }
    if preset != "lossless" {
        let (max_side, quality) = if preset == "extreme" {
            (1200, 55)
        } else {
            (1800, 75)
        };
        for obj in doc.objects.values_mut() {
            let Ok(stream) = obj.as_stream_mut() else {
                continue;
            };
            let d = &stream.dict;
            let name = |key: &[u8]| d.get(key).and_then(Object::as_name).ok();
            if name(b"Subtype") != Some(b"Image")
                || name(b"Filter") != Some(b"DCTDecode")
                || name(b"ColorSpace") != Some(b"DeviceRGB")
                || [b"SMask".as_slice(), b"Mask", b"Decode", b"DecodeParms"]
                    .iter()
                    .any(|k| d.get(k).is_ok())
            {
                continue;
            }
            let reader = image::ImageReader::with_format(
                std::io::Cursor::new(&stream.content),
                image::ImageFormat::Jpeg,
            );
            if !reader
                .into_dimensions()
                .is_ok_and(|(w, h)| u64::from(w) * u64::from(h) <= 32_000_000)
            {
                continue;
            }
            let Ok(img) =
                image::load_from_memory_with_format(&stream.content, image::ImageFormat::Jpeg)
            else {
                continue;
            };
            let img = if img.width().max(img.height()) > max_side {
                img.thumbnail(max_side, max_side)
            } else {
                img
            };
            let mut jpg = Vec::new();
            if image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpg, quality)
                .encode_image(&img)
                .is_ok()
                && jpg.len() < stream.content.len()
            {
                stream.dict.set("Width", img.width());
                stream.dict.set("Height", img.height());
                stream.set_content(jpg);
            }
        }
    }
    let output = save(&mut doc)?;
    Ok(if output.len() < bytes.len() {
        output
    } else {
        bytes.to_vec()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_corrupt_input() {
        assert!(open(b"broken", "").is_err());
    }
    #[test]
    fn merge_inherits_page_rotation_and_box() {
        let mut d = Document::with_version("1.5");
        let pages = d.new_object_id();
        let p = d.add_object(dictionary! {"Type"=>"Page","Parent"=>pages});
        d.set_object(pages,dictionary!{"Type"=>"Pages","Kids"=>vec![p.into()],"Count"=>1,"Rotate"=>90,"MediaBox"=>vec![0.into(),0.into(),200.into(),300.into()]});
        let root = d.add_object(dictionary! {"Type"=>"Catalog","Pages"=>pages});
        d.trailer.set("Root", root);
        let mut book = Book::default();
        book.append(d, &[1], 90, &[]).unwrap();
        let output = open(&book.finish().unwrap(), "").unwrap();
        let page = output.get_dictionary(output.get_pages()[&1]).unwrap();
        assert_eq!(page.get(b"Rotate").unwrap().as_i64().unwrap(), 180);
        assert!(page.has(b"MediaBox"));
    }
}
