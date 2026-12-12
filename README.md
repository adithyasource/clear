# clear

<table>
    <tbody>
        <tr>
            <td><a href="https://github.com/adithyasource/clear/releases/tag/1.1.2">download</a></td>
            <td><a href="https://clear.adithya.zip/" target="_blank">> product page</a></td>
        </tr>
    </tbody>
</table>

![image](https://github.com/adithyasource/clear/assets/140549783/bd4dae97-4b0b-466f-a1ff-570ae05a0eec)

## feedback

if there are any features or bug fixes you'd like to suggest, please open a new [issue](https://github.com/adithyasource/clear/issues)

## getting started

<table>
    <tbody>
        <tr>
            <th>dev requirements for the project</th>
            <td><a href="https://bun.com/" target="_blank">bun</a></td>
            <td><a href="https://www.rust-lang.org/tools/install" target="_blank">rust</a></td>
        </tr>
    </tbody>
</table>

you can run the code in development mode by doing the following:

- `git clone https://github.com/adithyasource/clear`
- `cd clear`
- `bun install`
- `bun dev`

to build the app, you can run `bun run tauri build` inside of `app/`

## contributing

thank you so much for considering contributing to clear!
expand the following sections to know more!

<details>
<summary>translations</summary>

you would need to look at the file
[Text.js](https://github.com/adithyasource/clear/blob/main/src/Text.js). here
you can find the translations for each language. some languages were originally
generated using google translate in order to get the ball rolling.

| language | status                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| french   | ✅ completed (by [@jer3m01](https://github.com/adithyasource/clear/pull/2))                                                                 |
| russian  | ✅ completed (by [@vladbrox](https://github.com/adithyasource/clear/issues/3))                                                              |
| japanese | google translate                                                                                                                            |
| spanish  | google translate                                                                                                                            |
| hindi    | ✅ completed (by [me](https://github.com/adithyasource/clear/commit/27fb8cf35fa3cbf12e3599de5067d64a83d3aed4), please feel free to improve) |

to update the file with more accurate translations you'll have to fork the
repository and create a new branch with your changes after which you can create
a pull request.\
\
you can add a new language by adding a new simple 2-3 letter key to the JSON for
every language.\
\
for example, to add a new language, say hebrew (shortened to he), change all
text snippets like this

```
"import Steam games": {
  jp: "Steam ゲームをインポートする",
  .
  .
  .
  he: "Your translation goes here"
},
```

if you would like to contribute to the translations but do not know how to do so
by modifying JSON or using Git/GitHub, you can create a
[new issue](https://github.com/adithyasource/clear/issues) with all the
improved/new translations for all the text.

</details>

<details>

<summary>code</summary>

you'll have to fork the repository and create a new branch with your changes
after which you can create a pull request.\
\
if you find any bugs, you can always open a
[new issue](https://github.com/adithyasource/clear/issues) or help fix the bug
by opening a pr

</details>

<details>

<summary>formatting and linting</summary>

<table>
    <tbody>
        <tr>
            <th>required editor tools</th>
            <td><a href="https://biomejs.dev/guides/getting-started/" target="_blank">biome</a></td>
        </tr>
    </tbody>
</table>

make sure to format and lint the code before committing, either by using your editor's features or by running `bun lint` and `bun format` inside `app/`

</details>

<details>
<summary>api</summary>
please setup <a href="https://www.usebruno.com/" target="_blank">bruno</a> and point it to the bruno folder in <code>api/</code>
</details>

## acknowledgments

<table>
    <tbody>
        <tr>
            <th>tech</th>
            <td><a href="https://tauri.app" target="_blank">tauri</a></td>
            <td><a href="https://www.solidjs.com" target="_blank">solidjs</a></td>
            <td><a href="https://tailwindcss.com" target="_blank">tailwind</a></td>
        </tr>
    </tbody>
</table>

<table>
    <tbody>
        <tr>
            <th>design</th>
            <td><a href="https://github.com/PreciousME/react-basicons" target="_blank">basicons</a></td>
        </tr>
    </tbody>
</table>

<table>
    <tbody>
        <tr>
            <th>for api</th>
            <td><a href="https://www.steamgriddb.com/api/v2" target="_blank">steamgriddb</a></td>
        </tr>
    </tbody>
</table>
