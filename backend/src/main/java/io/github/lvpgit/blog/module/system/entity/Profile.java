package io.github.lvpgit.blog.module.system.entity;

import java.util.List;

import com.baomidou.mybatisplus.annotation.*;
import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import com.fasterxml.jackson.annotation.JsonIgnore;
import io.github.lvpgit.blog.common.validation.LinkPatterns;
import io.github.lvpgit.blog.module.media.ImageLinks;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

@TableName(autoResultMap = true)
public class Profile {
    @JsonIgnore @TableId(type = IdType.INPUT)
    public Integer id = 1;
    @NotBlank @Size(max = 32)
    public String name;
    @Size(max = 40)
    public String role = "";
    @Size(max = 80)
    public String intro = "";
    @TableField(typeHandler = Jackson3TypeHandler.class)
    @NotNull @Size(max = 12)
    public List<@Size(max = 32) String> skills = List.of();
    @Size(max = 1500)
    public String bio = "";
    @Email @Size(max = 254)
    public String email = "";
    @Pattern(regexp = LinkPatterns.WEB) @Size(max = 500)
    public String github = "";
    @Pattern(regexp = LinkPatterns.WEB) @Size(max = 500)
    public String website = "";
    @NotNull @Pattern(regexp = ImageLinks.OPTIONAL)
    public String avatar = "";
    @NotNull @Pattern(regexp = "(?:/api/media/[a-f0-9-]{36}\\.pdf)?")
    public String resume = "";
    @TableField(exist = false)
    @NotNull @Size(max = 20)
    public List<@Valid @NotNull Experience> experiences = List.of();

    public enum ExperienceType { EDUCATION, INTERNSHIP, WORK, UNCLASSIFIED }

    public record Experience(
            @NotNull ExperienceType type,
            @NotBlank @Size(max = 40) String period,
            @NotBlank @Size(max = 60) String title,
            @NotNull @Size(max = 80) String organization,
            @NotNull @Size(max = 320) String description,
            @Size(max = 32) String degree,
            @Size(max = 60) String department) {
        public Experience {
            if (type != ExperienceType.EDUCATION) degree = null;
            if (type != ExperienceType.INTERNSHIP && type != ExperienceType.WORK) department = null;
        }
    }
}
