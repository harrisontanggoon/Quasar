package net.quasar.client.ui;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.input.KeyInput;
import net.minecraft.text.Text;
import net.quasar.client.Modules;
import org.lwjgl.glfw.GLFW;

import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/**
 * The Quasar menu, opened with Right Shift. Styled after the website:
 * near-black panel, purple/indigo gradient accents. The controls only toggle
 * the informational HUD — there's nothing here that affects fair play.
 */
public class QuasarScreen extends Screen {
    private static final int PANEL_BG = 0xF0050210; // near-black, slightly transparent
    private static final int BORDER   = 0xFFA855F7; // accent purple
    private static final int ACCENT   = 0xFFA855F7;
    private static final int ACCENT2  = 0xFF6366F1; // indigo
    private static final int MUTED    = 0xFF6B7280;

    private static final int PANEL_W = 240;
    private static final int PANEL_H = 210;

    private int left;
    private int top;

    public QuasarScreen() {
        super(Text.literal("Quasar"));
    }

    @Override
    protected void init() {
        left = this.width / 2 - PANEL_W / 2;
        top = this.height / 2 - PANEL_H / 2;

        int bx = left + 16;
        int bw = PANEL_W - 32;
        int by = top + 56;
        int gap = 24;

        addToggle(bx, by,            bw, "FPS Display", () -> Modules.showFps, v -> Modules.showFps = v);
        addToggle(bx, by + gap,      bw, "Coordinates", () -> Modules.showCoords, v -> Modules.showCoords = v);
        addToggle(bx, by + gap * 2,  bw, "Direction",   () -> Modules.showDirection, v -> Modules.showDirection = v);
        addToggle(bx, by + gap * 3,  bw, "Clock",       () -> Modules.showClock, v -> Modules.showClock = v);

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Close"), b -> this.close())
                .dimensions(bx, top + PANEL_H - 28, bw, 20)
                .build());
    }

    private void addToggle(int x, int y, int w, String name, BooleanSupplier getter, Consumer<Boolean> setter) {
        this.addDrawableChild(ButtonWidget.builder(label(name, getter.getAsBoolean()), b -> {
            boolean next = !getter.getAsBoolean();
            setter.accept(next);
            b.setMessage(label(name, next));
        }).dimensions(x, y, w, 20).build());
    }

    private Text label(String name, boolean on) {
        return Text.literal(name + "   " + (on ? "§aON" : "§7OFF"));
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        this.renderBackground(ctx, mouseX, mouseY, delta);

        // Panel
        ctx.fill(left, top, left + PANEL_W, top + PANEL_H, PANEL_BG);
        // Gradient header band
        ctx.fillGradient(left, top, left + PANEL_W, top + 44, ACCENT, ACCENT2);
        // Accent edges
        ctx.fill(left, top, left + PANEL_W, top + 2, BORDER);
        ctx.fill(left, top + PANEL_H - 2, left + PANEL_W, top + PANEL_H, BORDER);

        // Title
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("§lQUASAR"), this.width / 2, top + 12, 0xFFFFFFFF);
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("CLIENT"), this.width / 2, top + 26, 0xFFE9D5FF);
        ctx.drawTextWithShadow(this.textRenderer, Text.literal("Modules"), left + 16, top + 46, MUTED);

        super.render(ctx, mouseX, mouseY, delta);
    }

    @Override
    public boolean keyPressed(KeyInput input) {
        // Right Shift also closes the menu, mirroring how it opened.
        if (input.key() == GLFW.GLFW_KEY_RIGHT_SHIFT) {
            this.close();
            return true;
        }
        return super.keyPressed(input);
    }

    @Override
    public boolean shouldPause() {
        return false; // keep the world running while the menu is open
    }
}
