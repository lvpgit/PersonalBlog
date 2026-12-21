package io.github.lvpgit.blog.module.system.entity;

import com.baomidou.mybatisplus.annotation.*;
import com.fasterxml.jackson.annotation.JsonIgnore;
import io.github.lvpgit.blog.module.media.ImageLinks;
import jakarta.validation.constraints.*;

public class SiteSetting {
    @JsonIgnore @TableId(type = IdType.INPUT)
    public Integer id = 1;
    @JsonIgnore
    public long revision;
    @JsonIgnore @TableField(updateStrategy = FieldStrategy.ALWAYS)
    public String featuredId;
    @NotBlank @Size(max = 32)
    public String name;
    @NotBlank @Size(max = 48)
    public String headline;
    @NotNull @Size(max = 180)
    public String description;
    @NotNull @Pattern(regexp = ImageLinks.OPTIONAL)
    public String logo;
}
