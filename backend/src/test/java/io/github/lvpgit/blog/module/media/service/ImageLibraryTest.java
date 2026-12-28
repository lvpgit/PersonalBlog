package io.github.lvpgit.blog.module.media.service;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.UUID;

import javax.imageio.ImageIO;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.StudioPage;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.service.ArticleService;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import io.github.lvpgit.blog.module.system.entity.Profile;
import io.github.lvpgit.blog.module.system.service.PortfolioService;
import jakarta.servlet.Filter;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static io.github.lvpgit.blog.module.article.service.ArticleService.Action.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ImageLibraryTest {
    @TempDir static Path folder;
    @Autowired MediaService media;
    @Autowired ImageCatalog catalog;
    @Autowired ArticleService articles;
    @Autowired PortfolioService portfolio;

    @DynamicPropertySource
    static void uploads(DynamicPropertyRegistry registry) {
        registry.add("blog.uploads", () -> folder.toString());
    }

    private String image() throws Exception {
        byte[] bytes = Base64.getDecoder().decode("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==");
        // 调色板不同，确保同一用例里的两次上传确实是不同的图片。
        var unique = UUID.randomUUID().getLeastSignificantBits();
        for (int i = 0; i < 6; i++) bytes[13 + i] = (byte) (unique >> (i * 8));
        return catalog.upload(bytes, "C:\\fakepath\\结构图.gif").url();
    }

    private LibraryImage item(String url) throws Exception {
        return catalog.list(false).stream().filter(i -> i.url().equals(url)).findFirst().orElseThrow();
    }

    private void inUse(String url) {
        assertThatThrownBy(() -> catalog.manage(url.substring(ImageLinks.PREFIX.length()), ImageCatalog.Action.TRASH, 0))
                .isInstanceOf(ContentException.class).hasMessageContaining("引用");
    }

    private void accessible(String url, boolean visible) throws Exception {
        String name = url.substring(ImageLinks.PREFIX.length());
        assertThat(item(url).usages().stream().anyMatch(LibraryImage.Usage::visible)).isEqualTo(visible);
        if (visible) assertThat(media.read(name, false)).exists();
        else assertThatThrownBy(() -> media.read(name, false)).isInstanceOf(ContentException.class);
    }

    @Test
    void includesLegacyImagesAndBasenamesButNeverResumesOrOtherFiles() throws Exception {
        String old = UUID.randomUUID() + ".png";
        Files.write(folder.resolve(old), new byte[] { 1, 2, 3 });
        Files.writeString(folder.resolve("note.png"), "other");
        catalog.run(null);
        var output = new ByteArrayOutputStream();
        try (var document = new PDDocument()) {
            document.addPage(new PDPage());
            document.save(output);
        }
        String pdf = media.uploadResume(output.toByteArray());
        assertThat(Files.readAllBytes(media.read(pdf.substring(ImageLinks.PREFIX.length()), true)))
                .isEqualTo(output.toByteArray());
        String url = image();
        assertThat(item(url).name()).isEqualTo("结构图.gif");
        assertThat(item(ImageLinks.PREFIX + old).name()).isEqualTo(old);
        assertThat(item(ImageLinks.PREFIX + old).bytes()).isEqualTo(3);
        assertThat(media.imageSizes("![旧图](" + ImageLinks.PREFIX + old + ")")).isEmpty();
        assertThat(catalog.list(false)).extracting(LibraryImage::url).doesNotContain(pdf, ImageLinks.PREFIX + "note.png");
        accessible(url, false);
    }

    @Test
    void aSessionWithoutAuthorRoleCannotOpenPrivateImagesOrTheStudio(@Autowired WebApplicationContext app) throws Exception {
        var mvc = MockMvcBuilders.webAppContextSetup(app)
                .addFilters(app.getBean("springSecurityFilterChain", Filter.class)).build();
        var session = new MockHttpSession();
        var visitor = new TestingAuthenticationToken("reader", null, "ROLE_READER");
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
                new SecurityContextImpl(visitor));

        mvc.perform(get("/api/session").session(session)).andExpect(jsonPath("$.authenticated").value(false));
        mvc.perform(get("/api/admin/images").session(session)).andExpect(status().isForbidden());
        mvc.perform(get(image()).session(session)).andExpect(status().isNotFound());
    }

    @Test
    void cachedImagesStillRequireAPublicReference(@Autowired WebApplicationContext app) throws Exception {
        var mvc = MockMvcBuilders.webAppContextSetup(app)
                .addFilters(app.getBean("springSecurityFilterChain", Filter.class)).build();
        var output = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(1200, 640, BufferedImage.TYPE_INT_RGB), "jpg", output);
        String url = catalog.upload(output.toByteArray(), "image.jpg").url();
        String variant = url + "?w=800";
        String name = url.substring(ImageLinks.PREFIX.length());
        var cached = media.read(name, true, 800);
        assertThat(ImageIO.read(cached.getInputStream()).getWidth()).isEqualTo(800);
        mvc.perform(get(variant)).andExpect(status().isNotFound());

        var post = new Article();
        post.id = "image-visibility";
        post.title = "配图权限";
        post.body = "![图片](" + url + ")";
        var published = articles.save(post, true, null, null);
        var sizes = articles.detail(post.id).imageSizes();
        assertThat(sizes.get(url).width()).isEqualTo(1200);
        assertThat(sizes.get(url).height()).isEqualTo(640);
        var response = mvc.perform(get(variant)).andExpect(status().isOk())
                .andExpect(content().contentType("image/jpeg")).andReturn().getResponse();
        assertThat(response.getHeader("Cache-Control")).contains("private", "no-cache");
        String tag = response.getHeader("ETag");
        mvc.perform(get(variant).header("If-None-Match", tag)).andExpect(status().isNotModified());
        mvc.perform(get(url + "?w=801")).andExpect(status().isBadRequest());
        articles.manage(post.id, WITHDRAW, published.changedAt());
        mvc.perform(get(variant).header("If-None-Match", tag)).andExpect(status().isNotFound());
        Files.delete(media.read(name, true));
        assertThatThrownBy(() -> media.read(name, true, 800)).isInstanceOf(ContentException.class);
    }

    @Test
    void imageFormatComesFromDecodedContent() throws Exception {
        var picture = new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB);
        var output = new ByteArrayOutputStream();
        ImageIO.write(picture, "jpg", output);
        assertThat(catalog.upload(output.toByteArray(), "camera.png").url()).endsWith(".jpg");
        output.reset();
        ImageIO.write(picture, "bmp", output);
        assertThatThrownBy(() -> catalog.upload(output.toByteArray(), "photo.png"))
                .isInstanceOf(ContentException.class).hasMessageContaining("JPG");
    }

    @Test
    void unreadableOrOversizedFilesNeverReachStorage() throws Exception {
        String[] existing = folder.toFile().list();
        assertThatThrownBy(() -> catalog.upload("GIF89a".getBytes(), "broken.gif"))
                .isInstanceOf(ContentException.class).hasMessageContaining("GIF");
        assertThatThrownBy(() -> media.uploadResume("%PDF-1.7".getBytes()))
                .isInstanceOf(ContentException.class).hasMessageContaining("PDF");
        var wide = new BufferedImage(32769, 1, BufferedImage.TYPE_BYTE_GRAY);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(wide, "png", bytes);
        assertThatThrownBy(() -> catalog.upload(bytes.toByteArray(), "wide.png"))
                .isInstanceOf(ContentException.class).hasMessageContaining("像素");
        assertThat(folder.toFile().list()).containsExactlyInAnyOrder(existing);
    }

    @Test
    void thumbnailsAreBoundedWithoutOverwritingTheSource() throws Exception {
        var original = new BufferedImage(1920, 1080, BufferedImage.TYPE_INT_ARGB);
        var output = new ByteArrayOutputStream();
        ImageIO.write(original, "png", output);
        String url = catalog.upload(output.toByteArray(), "wide.png").url();
        String name = url.substring(ImageLinks.PREFIX.length());
        var preview = ImageIO.read(media.thumbnail(name).getInputStream());
        assertThat(preview.getWidth()).isEqualTo(480);
        assertThat(preview.getHeight()).isEqualTo(270);
        assertThat(Files.readAllBytes(media.read(name, true))).isEqualTo(output.toByteArray());
        accessible(url, false);
    }

    @Test
    void publicationHistoryAndDraftEditsTrackUniqueReferences() throws Exception {
        String url = image();
        String nextUrl = image();
        var post = new Article();
        post.id = "image-reuse";
        post.title = "引用测试";
        post.body = "![一](" + url + ")\n![二](" + url + ")";
        var draft = articles.save(post, false, null, null);
        inUse(url);
        assertThat(item(url).usages()).extracting(LibraryImage.Usage::kind).containsExactly("draft");
        accessible(url, false);

        var first = articles.save(post, true, draft.changedAt(), null);
        assertThat(item(url).usages()).extracting(LibraryImage.Usage::kind).containsExactlyInAnyOrder("article", "history");
        accessible(url, true);
        post.body = "![替换](" + nextUrl + ")";
        var second = articles.save(post, true, first.changedAt(), null);
        var old = item(url).usages().getFirst();
        assertThat(old.title()).isEqualTo(post.title);
        assertThat(old.version()).isEqualTo(1);
        accessible(url, false);
        accessible(nextUrl, true);
        var restored = articles.restore(post.id, old.revisionId(), second.changedAt(), false);
        assertThat(item(url).usages()).extracting(LibraryImage.Usage::kind).containsExactlyInAnyOrder("draft", "history");
        accessible(url, false);
        articles.manage(post.id, DISCARD_DRAFT, restored.changedAt());
        assertThat(item(url).usages()).extracting(LibraryImage.Usage::kind).containsExactly("history");
        articles.manage(post.id, WITHDRAW, articles.edit(post.id).changedAt());
        accessible(nextUrl, false);
        articles.manage(post.id, DELETE, articles.edit(post.id).changedAt());
        inUse(url);
        assertThat(item(url).usages()).singleElement().matches(LibraryImage.Usage::trashed);
        assertThat(item(nextUrl).usages()).hasSize(2).allMatch(LibraryImage.Usage::trashed);
        accessible(nextUrl, false);
        var trash = articles.list(1, new StudioPage.Filter("trash", "", "", "", post.id));
        articles.manage(post.id, PURGE, trash.items().getFirst().changedAt());
        assertThat(item(url).usages()).isEmpty();
        assertThat(item(nextUrl).usages()).isEmpty();
    }

    @Test
    void anImageInDraftHistoryStaysPrivateUntilItsSnapshotExpires() throws Exception {
        String url = image();
        var article = new Article();
        article.id = "draft-image";
        article.title = "仅草稿";
        article.body = "![说明](" + url + ")";
        var entry = articles.save(article, false, null, null);
        article.body = "已替换";
        entry = articles.save(article, false, entry.changedAt(), null);
        var usage = item(url).usages().getFirst();
        inUse(url);
        assertThat(usage.kind()).isEqualTo("draftHistory");
        assertThat(usage.revisionId()).isEqualTo(articles.history(article.id, true).getFirst().id());
        accessible(url, false);
        for (int i = 0; i < 10; i++) {
            article.body = "新版 " + i;
            entry = articles.save(article, false, entry.changedAt(), null);
        }
        assertThat(item(url).usages()).isEmpty();
        accessible(url, false);
    }

    @Test
    void mixedProjectAndProfileUsesFollowTheirCurrentVisibility() throws Exception {
        String url = image();
        var before = portfolio.manage();
        var project = before.projects().getFirst();
        project.cover = project.diagram = url;
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, before.revision(), null);
        inUse(url);
        accessible(url, false);
        var profile = new Profile();
        profile.name = "测试作者";
        profile.avatar = url;
        var saved = portfolio.saveProfile(profile, hidden.revision());
        accessible(url, true);
        profile.avatar = "";
        var cleared = portfolio.saveProfile(profile, saved.revision());
        accessible(url, false);
        project.hidden = false;
        var shown = portfolio.saveProject(project, false, cleared.revision(), null);
        accessible(url, true);
        shown.site().logo = url;
        var branded = portfolio.saveSite(shown.site(), shown.featuredId(), shown.revision());
        assertThat(item(url).usages()).extracting(LibraryImage.Usage::kind).containsExactlyInAnyOrder("cover", "diagram", "logo");
        project.hidden = true;
        var logoOnly = portfolio.saveProject(project, false, branded.revision(), null);
        accessible(url, true);
        logoOnly.site().logo = "";
        portfolio.saveSite(logoOnly.site(), null, logoOnly.revision());
        accessible(url, false);
    }
}
