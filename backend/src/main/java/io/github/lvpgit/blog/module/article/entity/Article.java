package io.github.lvpgit.blog.module.article.entity;

import java.time.LocalDate;
import java.util.List;

import com.baomidou.mybatisplus.annotation.*;
import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.*;

@TableName(autoResultMap = true)
@JsonInclude(JsonInclude.Include.NON_NULL)
public class Article {
    @JsonIgnore @TableId(type = IdType.AUTO)
    public Long rowId;
    @JsonIgnore
    public boolean draft;
    @JsonIgnore
    public long changedAt;
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    public Long purgeAt;
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    public Long scheduledAt;

    public boolean withdrawn;
    public boolean pinned;
    public boolean featured;

    @NotBlank @Pattern(regexp = "[a-z0-9-]{1,64}")
    public String id;
    @NotBlank @Size(max = 120)
    public String title;
    @NotNull @Size(max = 220)
    public String summary = "";
    @NotNull @Size(max = 1_000_000)
    public String body;
    @TableField(exist = false)
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    public String snippet;
    @TableField(exist = false)
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    public Long views;
    @NotNull @Size(max = 32)
    @TableField(typeHandler = Jackson3TypeHandler.class)
    public List<@Size(max = 64) String> tags = List.of();
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    public String project;
    @Pattern(regexp = "[a-z0-9-]{1,64}")
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    public String seriesId;
    @JsonIgnore
    public int seriesPosition;
    @TableField("post_date")
    public LocalDate date;
}
