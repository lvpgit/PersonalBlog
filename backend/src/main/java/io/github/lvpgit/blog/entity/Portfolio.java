package io.github.lvpgit.blog.entity;

import java.util.List;

import com.baomidou.mybatisplus.annotation.*;
import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import jakarta.validation.constraints.*;

@TableName(autoResultMap = true)
public class Portfolio {
    @TableId(type = IdType.INPUT)
    public Integer id = 1;
    public long revision;
    public String featuredId;
    @TableField(typeHandler = Jackson3TypeHandler.class)
    public Profile profile;

    public record Profile(
            @NotBlank @Size(max = 32) String name,
            @Size(max = 40) String role,
            @Size(max = 80) String intro,
            @NotNull @Size(max = 12) List<@Size(max = 32) String> skills,
            @Size(max = 1500) String bio,
            @Email @Size(max = 254) String email,
            @Pattern(regexp = Project.LINK) @Size(max = 500) String github,
            @Pattern(regexp = Project.LINK) @Size(max = 500) String website) {}
}
