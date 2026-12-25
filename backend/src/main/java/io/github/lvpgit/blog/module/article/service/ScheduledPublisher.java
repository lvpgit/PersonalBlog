package io.github.lvpgit.blog.module.article.service;

import java.util.concurrent.TimeUnit;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class ScheduledPublisher {
    private static final Logger log = LoggerFactory.getLogger(ScheduledPublisher.class);

    private final ArticleMapper mapper;
    private final ArticleService articles;

    ScheduledPublisher(ArticleMapper mapper, ArticleService articles) {
        this.mapper = mapper;
        this.articles = articles;
    }

    @Scheduled(fixedDelay = 10, timeUnit = TimeUnit.SECONDS)
    void publishDue() {
        long now = System.currentTimeMillis();
        for (var id : mapper.due(now)) {
            try {
                var entry = articles.edit(id);
                var draft = entry.draft();
                // 扫描后可能改期或取消。实际发布仍在单篇事务内加锁并核对版本，多实例只会成功一次。
                if (draft != null && draft.scheduledAt != null && draft.scheduledAt <= now) {
                    articles.save(draft, true, entry.changedAt(), false);
                }
            } catch (ContentException e) {
                log.debug("定时稿 {} 状态已变化，跳过本次发布", id);
            } catch (RuntimeException e) {
                log.error("定时发布失败，保留预约等待重试。文章 {}，异常 {}", id, e.getClass().getSimpleName());
            }
        }
    }
}
